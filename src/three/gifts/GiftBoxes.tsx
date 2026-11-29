import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { gsap } from 'gsap'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import * as THREE from 'three'
import { useWonderStore, type GiftId } from '../../store/useWonderStore'
import { gold, paper, satin } from '../lib/materials'
import { getGlowTexture } from '../lib/procedural'
import { blocksScene, setSceneCursor, wasSceneDrag } from '../../lib/scenePointer'
import { emitScene } from '../../lib/sceneEvents'
import { triggerBurst } from '../effects/MagicBurst'

interface GiftSpec {
  id: GiftId
  box: string
  ribbon: string
  size: [number, number, number] // w, h, d
  position: [number, number, number]
  rotY: number
  boxMetal: number
}

/** Matches the five gifts of §5.5 / lib/gifts.ts. Placed in front of the tree so the hero camera sees them. */
export const GIFT_SPECS: GiftSpec[] = [
  { id: 'emerald', box: '#0F3D2E', ribbon: '#D4AF72', size: [0.82, 0.6, 0.82], position: [-1.35, 0, 1.45], rotY: 0.35, boxMetal: 0.05 },
  { id: 'ruby', box: '#B42424', ribbon: '#D4AF72', size: [0.66, 0.5, 0.66], position: [0.05, 0, 2.05], rotY: -0.2, boxMetal: 0.05 },
  { id: 'champagne', box: '#D4AF72', ribbon: '#F5F1E8', size: [0.95, 0.72, 0.78], position: [1.45, 0, 1.3], rotY: 0.55, boxMetal: 0.35 },
  { id: 'snow', box: '#F1EDE4', ribbon: '#0F3D2E', size: [0.52, 0.92, 0.52], position: [-2.15, 0, 0.35], rotY: -0.3, boxMetal: 0.02 },
  { id: 'midnight', box: '#13243A', ribbon: '#C9CED6', size: [0.6, 0.42, 0.6], position: [1.0, 0, 2.55], rotY: 0.15, boxMetal: 0.08 },
]

/**
 * Object handles for the opening timeline (GSAP animates these refs directly, never React state).
 *  - float: hover lift (owned by the per-frame hover logic)
 *  - anim: shake / lift (owned by the timeline), so the two never fight over one transform
 *  - ribbon: all ribbon bands + the bow, one mesh, so "loosens and vanishes" is one object
 *  - lid: group pivoting on the lid's back edge, so the lid can hinge open
 *  - glow: additive sprite (not a light: adding a light would change every shader program)
 */
export interface GiftHandles {
  root: THREE.Group
  float: THREE.Group
  anim: THREE.Group
  lid: THREE.Group
  ribbon: THREE.Mesh
  glow: THREE.Sprite
  height: number
  bodyH: number
}
export const giftHandles = new Map<GiftId, GiftHandles>()

const placed = (g: THREE.BufferGeometry, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)))

/**
 * Three merged meshes per gift (body, lid, ribbon+bow) instead of ~9 separate ones.
 * Measured reason: on a slowed CPU the frame cost is per draw call (Phase 3 profile).
 */
function buildGiftGeometry(spec: GiftSpec) {
  const [w, h, d] = spec.size
  const bodyH = h * 0.8
  const lidH = h * 0.2
  const rw = Math.min(w, d) * 0.14
  const lidW = w * 1.06
  const lidD = d * 1.06
  const body = new RoundedBoxGeometry(w, bodyH, d, 2, 0.025).translate(0, bodyH / 2, 0)
  // Lid geometry is centred on the hinge pivot (back edge), see the lid group below.
  const lid = new RoundedBoxGeometry(lidW, lidH, lidD, 2, 0.02).translate(0, lidH / 2, d * 0.53)
  const s = Math.min(w, d) * 1.5
  const top = bodyH + lidH
  const parts = [
    placed(new THREE.BoxGeometry(w + 0.012, bodyH + 0.004, rw), [0, bodyH / 2, 0]),
    placed(new THREE.BoxGeometry(rw, bodyH + 0.004, d + 0.012), [0, bodyH / 2, 0]),
    placed(new THREE.BoxGeometry(lidW + 0.012, lidH + 0.006, rw), [0, bodyH + lidH / 2, 0]),
    placed(new THREE.BoxGeometry(rw, lidH + 0.006, lidD + 0.012), [0, bodyH + lidH / 2, 0]),
    placed(new THREE.TorusGeometry(0.12 * s, 0.032 * s, 8, 18), [-0.11 * s, top + 0.06 * s, 0], [0.5, 0, 0.75], [1, 0.7, 0.55]),
    placed(new THREE.TorusGeometry(0.12 * s, 0.032 * s, 8, 18), [0.11 * s, top + 0.06 * s, 0], [0.5, 0, -0.75], [1, 0.7, 0.55]),
    placed(new THREE.SphereGeometry(0.05 * s, 10, 8), [0, top + 0.03 * s, 0]),
  ]
  const ribbon = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  return { body, lid, ribbon, bodyH, d }
}

function Gift({ spec }: { spec: GiftSpec }) {
  const root = useRef<THREE.Group>(null)
  const float = useRef<THREE.Group>(null)
  const anim = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Group>(null)
  const ribbon = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.Sprite>(null)
  const hover = useRef(0)
  const hoverTarget = useRef(0)
  const geo = useMemo(() => buildGiftGeometry(spec), [spec])
  const boxMat = useMemo(
    () => new THREE.MeshPhongMaterial({ color: spec.box, ...(spec.boxMetal > 0.2 ? gold() : paper()) }),
    [spec.box, spec.boxMetal],
  )
  const ribbonMat = useMemo(() => new THREE.MeshPhongMaterial({ color: spec.ribbon, ...satin() }), [spec.ribbon])
  useEffect(
    () => () => {
      boxMat.dispose()
      ribbonMat.dispose()
      geo.body.dispose()
      geo.lid.dispose()
      geo.ribbon.dispose()
    },
    [boxMat, ribbonMat, geo],
  )

  useEffect(() => {
    if (root.current && float.current && anim.current && lid.current && ribbon.current && glow.current)
      giftHandles.set(spec.id, {
        root: root.current,
        float: float.current,
        anim: anim.current,
        lid: lid.current,
        ribbon: ribbon.current,
        glow: glow.current,
        height: spec.size[1],
        bodyH: geo.bodyH,
      })
    return () => {
      giftHandles.delete(spec.id)
    }
  }, [spec.id, spec.size, geo.bodyH])

  // Step 1 of the sequence: hover float (gentle lift + bob), frame-rate independent.
  useFrame((state, delta) => {
    const k = 1 - Math.exp(-8 * Math.min(delta, 0.1))
    hover.current += (hoverTarget.current - hover.current) * k
    if (!float.current) return
    const reduced = useWonderStore.getState().reducedMotion
    const bob = reduced ? 0 : Math.sin(state.clock.elapsedTime * 2.4) * 0.025 * hover.current
    float.current.position.y = hover.current * 0.09 + bob
  })

  const interactive = () => {
    const st = useWonderStore.getState()
    return st.sceneReady && st.gifts[spec.id] !== 'opening'
  }
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    if (blocksScene(e.nativeEvent) || !interactive()) return
    e.stopPropagation()
    hoverTarget.current = 1
    setSceneCursor(true)
    emitScene('gift:hover', spec.id)
  }
  const onOut = () => {
    hoverTarget.current = 0
    setSceneCursor(false)
  }
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (blocksScene(e.nativeEvent) || wasSceneDrag() || !interactive()) return
    e.stopPropagation()
    useWonderStore.getState().requestGiftOpen(spec.id)
  }

  return (
    <group
      ref={root}
      name={`gift-${spec.id}`}
      position={spec.position}
      rotation-y={spec.rotY}
      onPointerOver={onOver}
      onPointerOut={onOut}
      onClick={onClick}
    >
      <group ref={float}>
        <group ref={anim}>
          <mesh geometry={geo.body} material={boxMat} castShadow />
          <group ref={lid} position={[0, geo.bodyH, -geo.d * 0.53]}>
            <mesh geometry={geo.lid} material={boxMat} castShadow />
          </group>
          <mesh ref={ribbon} geometry={geo.ribbon} material={ribbonMat} castShadow />
        </group>
      </group>
      {/* Golden light from inside the open box. */}
      <sprite ref={glow} position={[0, spec.size[1] * 0.85, 0]} scale={0.001} visible={false} raycast={() => null}>
        <spriteMaterial map={getGlowTexture()} color="#FFD98F" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  )
}

/**
 * Plays the opening sequence (§5.5) with one GSAP timeline per gift, animating scene objects
 * directly through refs:
 *   hover float → click → camera closes in → 3 shakes → ribbon loosens → ribbon vanishes →
 *   lid opens → golden light → sparkle burst → rising particles → message card (DOM, animated).
 * Also plays "wrap them up again". Holds an interaction lock until the card is closed.
 */
function GiftDirector() {
  const camera = useThree((s) => s.camera)
  const timelines = useRef(new Map<GiftId, gsap.core.Timeline>())

  useEffect(() => {
    const tmp = new THREE.Vector3()
    const dir = new THREE.Vector3()
    const top = new THREE.Vector3()

    const focusOn = (h: GiftHandles) => {
      h.root.getWorldPosition(tmp)
      dir.set(camera.position.x - tmp.x, 0, camera.position.z - tmp.z).normalize()
      const dist = 3.1 + h.height
      // Aim below the gift so it rides in the upper part of the frame, clear of the message card.
      useWonderStore.getState().setCameraFocus({
        pos: [tmp.x + dir.x * dist, 1.55 + h.height, tmp.z + dir.z * dist],
        look: [tmp.x, h.height * 0.6 - 0.8, tmp.z],
        kind: 'gift',
      })
    }

    const play = (id: GiftId) => {
      const h = giftHandles.get(id)
      const st = useWonderStore.getState()
      if (!h) {
        st.setGiftPhase(id, 'open')
        st.showGiftCard(id)
        return
      }
      timelines.current.get(id)?.kill()
      st.setGiftPhase(id, 'opening')
      st.lockInteraction()
      focusOn(h)
      const glowMat = h.glow.material as THREE.SpriteMaterial
      const finish = () => {
        const s2 = useWonderStore.getState()
        s2.setGiftPhase(id, 'open')
        s2.showGiftCard(id)
        emitScene('gift:card', id)
      }

      if (st.reducedMotion) {
        // Reduced motion: no shakes, ribbon flight or burst. The lid opens, the glow fades in, the card appears.
        const tl = gsap.timeline({ onComplete: finish })
        tl.set(h.ribbon, { visible: false })
          .to(h.lid.rotation, { x: -1.9, duration: 0.35, ease: 'power1.out' })
          .set(h.glow, { visible: true })
          .to(glowMat, { opacity: 0.8, duration: 0.3 }, '<')
          .to(h.glow.scale, { x: 1.8, y: 1.8, z: 1.8, duration: 0.3 }, '<')
        timelines.current.set(id, tl)
        return
      }

      const shake = (z: number) => ({ z, duration: 0.07, ease: 'power1.inOut', yoyo: true, repeat: 1 })
      const tl = gsap.timeline({ onComplete: finish })
      tl.to(h.anim.position, { y: 0.06, duration: 0.45, ease: 'power2.out' })
        // Three shakes.
        .call(() => emitScene('gift:shake', id))
        .to(h.anim.rotation, shake(0.13))
        .to(h.anim.rotation, shake(-0.13))
        .call(() => emitScene('gift:shake', id), undefined, '+=0.08')
        .to(h.anim.rotation, shake(0.15))
        .to(h.anim.rotation, shake(-0.15))
        .call(() => emitScene('gift:shake', id), undefined, '+=0.08')
        .to(h.anim.rotation, shake(0.1))
        .to(h.anim.rotation, { z: 0, duration: 0.12, ease: 'power2.out' })
        // Ribbon loosens (swells)…
        .call(() => emitScene('gift:ribbon', id), undefined, '+=0.1')
        .to(h.ribbon.scale, { x: 1.07, y: 1.05, z: 1.07, duration: 0.28, ease: 'power2.out' })
        // …then lifts away and vanishes.
        .to(h.ribbon.position, { y: 0.35, duration: 0.42, ease: 'power2.in' })
        .to(h.ribbon.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.42, ease: 'power2.in' }, '<')
        .set(h.ribbon, { visible: false })
        // Lid hinges open.
        .call(() => emitScene('gift:open', id))
        .to(h.lid.rotation, { x: -1.95, duration: 0.75, ease: 'back.out(1.5)' })
        .to(h.lid.position, { y: h.bodyH + 0.05, duration: 0.3, ease: 'power2.out' }, '<')
        // Golden light pours out.
        .set(h.glow, { visible: true }, '<0.1')
        .to(glowMat, { opacity: 0.95, duration: 0.5, ease: 'power2.out' }, '<')
        .to(h.glow.scale, { x: 2.6, y: 2.6, z: 2.6, duration: 0.6, ease: 'power3.out' }, '<')
        // Sparkle burst + rising particles (one shared system).
        .call(
          () => {
            h.glow.getWorldPosition(top)
            triggerBurst(top, 0.8 + h.height * 0.4)
            emitScene('gift:sparkle', id)
          },
          undefined,
          '<0.15',
        )
        // Glow settles to a soft steady light; the card follows.
        .to(h.glow.scale, { x: 1.7, y: 1.7, z: 1.7, duration: 1.2, ease: 'sine.inOut' }, '+=0.2')
        .to(glowMat, { opacity: 0.7, duration: 1.2 }, '<')
        .to(h.anim.position, { y: 0, duration: 0.6, ease: 'power2.inOut' }, '<')
      timelines.current.set(id, tl)
    }

    const wrapAll = () => {
      for (const [id, h] of giftHandles) {
        timelines.current.get(id)?.kill()
        const glowMat = h.glow.material as THREE.SpriteMaterial
        const wasOpen = !h.ribbon.visible || h.lid.rotation.x < -0.01
        const tl = gsap.timeline()
        tl.set(h.anim.position, { y: 0 }, 0)
          .set(h.anim.rotation, { z: 0 }, 0)
          .to(glowMat, { opacity: 0, duration: 0.35 }, 0)
          .set(h.glow, { visible: false }, 0.35)
          .set(h.glow.scale, { x: 0.001, y: 0.001, z: 0.001 }, 0.35)
          .to(h.lid.rotation, { x: 0, duration: 0.5, ease: 'power2.inOut' }, 0)
          .to(h.lid.position, { y: h.bodyH, duration: 0.5, ease: 'power2.inOut' }, 0)
        if (wasOpen) {
          tl.set(h.ribbon, { visible: true }, 0.4)
            .fromTo(h.ribbon.position, { y: 0.3 }, { y: 0, duration: 0.45, ease: 'power2.out' }, 0.4)
            .fromTo(h.ribbon.scale, { x: 0.001, y: 0.001, z: 0.001 }, { x: 1, y: 1, z: 1, duration: 0.45, ease: 'back.out(1.6)' }, 0.4)
        }
        timelines.current.set(id, tl)
      }
      useWonderStore.getState().resetGifts()
      emitScene('gift:wrap')
    }

    const unsubOpen = useWonderStore.subscribe(
      (s) => s.giftRequest,
      (req) => {
        if (req) play(req.id)
      },
    )
    // Skip button / Escape: finish the opening at once (the message card appears).
    const unsubSkip = useWonderStore.subscribe(
      (s) => s.skipRequest,
      () => {
        for (const tl of timelines.current.values()) if (tl.isActive()) tl.progress(1)
      },
    )
    const unsubWrap = useWonderStore.subscribe(
      (s) => s.wrapRequest,
      () => wrapAll(),
    )
    // When the card closes, release the camera and the interaction lock.
    const unsubCard = useWonderStore.subscribe(
      (s) => s.giftCard,
      (card, prev) => {
        if (prev && !card) {
          const st = useWonderStore.getState()
          st.setCameraFocus(null)
          if (st.interactionLocks > 0) st.unlockInteraction()
        }
      },
    )
    return () => {
      unsubOpen()
      unsubSkip()
      unsubWrap()
      unsubCard()
      for (const tl of timelines.current.values()) tl.kill()
    }
  }, [camera])
  return null
}

export function GiftBoxes() {
  return (
    <group name="gifts">
      {GIFT_SPECS.map((g) => (
        <Gift key={g.id} spec={g} />
      ))}
      <GiftDirector />
    </group>
  )
}
