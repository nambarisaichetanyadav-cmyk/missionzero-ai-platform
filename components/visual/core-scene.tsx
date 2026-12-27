'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const CYAN = '#22d3ee'
const EMERALD = '#34d399'
const WHITE = '#f4f4f5'
const DUST_COUNT = 160
const SHELL_LAT = 16
const SHELL_LON = 28

/** Soft Gaussian radial glow texture — completely eliminates hard circular disc edges. */
function useSoftGlowTexture(innerRgba: string, midRgba: string) {
  const texture = useMemo(() => {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const half = size / 2
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half)
    gradient.addColorStop(0, innerRgba)
    gradient.addColorStop(0.28, midRgba)
    gradient.addColorStop(0.62, 'rgba(34, 211, 238, 0.04)')
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }, [innerRgba, midRgba])

  useEffect(() => () => texture?.dispose(), [texture])
  return texture
}

const CORE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`

const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uActive;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uDeep;

  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.35);
    float rimSharp = pow(1.0 - ndotv, 4.6);

    vec3 p = normalize(vLocalPos);
    float t = uTime * mix(0.45, 1.15, uActive);
    float wave1 = sin(p.x * 4.5 + p.y * 2.8 + t * 1.4) * 0.5 + 0.5;
    float wave2 = sin(p.z * 5.2 - p.x * 3.1 - t * 1.1 + wave1 * 2.0) * 0.5 + 0.5;
    float energy = smoothstep(0.18, 0.92, wave1 * 0.55 + wave2 * 0.45);

    // Latitude scan pulse
    float scan = smoothstep(0.92, 1.0, sin(p.y * 10.0 - t * 2.2) * 0.5 + 0.5);

    vec3 swirl = mix(uColorB, uColorA, energy);
    vec3 interior = mix(uDeep, swirl * 0.52, energy * 0.58 + scan * 0.25);
    vec3 col = interior + swirl * fresnel * mix(1.05, 1.55, uActive);
    col += vec3(0.92, 0.98, 1.0) * rimSharp * mix(0.65, 1.05, uActive);

    float alpha = mix(0.84, 0.98, fresnel);
    gl_FragColor = vec4(col, alpha);
  }
`

function CoreRig({ active }: { active: boolean }) {
  const rig = useRef<THREE.Group>(null)
  const core = useRef<THREE.Mesh>(null)
  const inner = useRef<THREE.Mesh>(null)
  const dotShell = useRef<THREE.Points>(null)
  const tickRing = useRef<THREE.LineSegments>(null)
  const ringA = useRef<THREE.Mesh>(null)
  const ringB = useRef<THREE.Mesh>(null)
  const ringC = useRef<THREE.Mesh>(null)
  const satellites = useRef<THREE.Group>(null)
  const dust = useRef<THREE.Points>(null)
  const bloomSprite = useRef<THREE.Sprite>(null)

  const glowMain = useSoftGlowTexture('rgba(52, 211, 153, 0.34)', 'rgba(34, 211, 238, 0.14)')
  const glowDot = useSoftGlowTexture('rgba(255, 255, 255, 0.95)', 'rgba(34, 211, 238, 0.42)')

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uActive: { value: active ? 1 : 0 },
      uColorA: { value: new THREE.Color(CYAN) },
      uColorB: { value: new THREE.Color(EMERALD) },
      uDeep: { value: new THREE.Color('#04090c') },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  // Precision dotted neural globe shell around the core
  const shellPositions = useMemo(() => {
    const coords: number[] = []
    const r = 1.24
    for (let i = 1; i < SHELL_LAT; i += 1) {
      const phi = (i / SHELL_LAT) * Math.PI
      const ringCount = Math.max(8, Math.round(SHELL_LON * Math.sin(phi)))
      for (let j = 0; j < ringCount; j += 1) {
        const theta = (j / ringCount) * Math.PI * 2
        coords.push(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi),
          r * Math.sin(phi) * Math.sin(theta),
        )
      }
    }
    return new Float32Array(coords)
  }, [])

  // Machined radar tick ring (72 radial precision ticks)
  const tickGeometry = useMemo(() => {
    const count = 72
    const verts = new Float32Array(count * 2 * 3)
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2
      const major = i % 6 === 0
      const rIn = major ? 1.56 : 1.6
      const rOut = major ? 1.72 : 1.67
      const idx = i * 6
      verts[idx] = Math.cos(angle) * rIn
      verts[idx + 1] = Math.sin(angle) * rIn
      verts[idx + 2] = 0
      verts[idx + 3] = Math.cos(angle) * rOut
      verts[idx + 4] = Math.sin(angle) * rOut
      verts[idx + 5] = 0
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3))
    return geo
  }, [])

  useEffect(() => () => tickGeometry.dispose(), [tickGeometry])

  const dustPositions = useMemo(() => {
    const arr = new Float32Array(DUST_COUNT * 3)
    for (let i = 0; i < DUST_COUNT; i += 1) {
      const r = 2.05 + Math.random() * 2.8
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.72
      arr[i * 3 + 2] = r * Math.cos(phi)
    }
    return arr
  }, [])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const spin = active ? 1.75 : 1
    const ease = 1 - Math.exp(-dt * 4)

    uniforms.uTime.value = t
    uniforms.uActive.value = THREE.MathUtils.lerp(uniforms.uActive.value, active ? 1 : 0, ease)

    if (rig.current) {
      rig.current.rotation.y = THREE.MathUtils.lerp(
        rig.current.rotation.y,
        state.pointer.x * 0.36 + Math.sin(t * 0.16) * 0.08,
        ease,
      )
      rig.current.rotation.x = THREE.MathUtils.lerp(rig.current.rotation.x, -state.pointer.y * 0.2, ease)
    }

    if (core.current) {
      core.current.rotation.y += dt * 0.16 * spin
      core.current.scale.setScalar(1 + Math.sin(t * (active ? 2.4 : 1.15)) * (active ? 0.032 : 0.012))
    }

    if (inner.current) {
      inner.current.scale.setScalar(0.36 + Math.sin(t * (active ? 3.2 : 1.6)) * 0.04)
    }

    if (dotShell.current) {
      dotShell.current.rotation.y -= dt * 0.11 * spin
      dotShell.current.rotation.z = Math.sin(t * 0.22) * 0.08
    }

    if (tickRing.current) tickRing.current.rotation.z += dt * 0.08 * spin
    if (ringA.current) ringA.current.rotation.z += dt * 0.28 * spin
    if (ringB.current) ringB.current.rotation.z -= dt * 0.2 * spin
    if (ringC.current) ringC.current.rotation.z += dt * 0.14 * spin
    if (satellites.current) satellites.current.rotation.y += dt * 0.42 * spin

    if (dust.current) {
      dust.current.rotation.y -= dt * 0.025
      dust.current.rotation.x = Math.sin(t * 0.09) * 0.05
    }

    if (bloomSprite.current) {
      const mat = bloomSprite.current.material as THREE.SpriteMaterial
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, active ? 0.92 : 0.68, ease)
    }
  })

  return (
    <group ref={rig} scale={0.95}>
      {/* Soft volumetric background bloom */}
      {glowMain ? (
        <sprite ref={bloomSprite} position={[0, 0, -0.6]} scale={[4.8, 4.8, 1]}>
          <spriteMaterial
            map={glowMain}
            transparent
            opacity={0.7}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      ) : null}

      {/* Inner bright plasma nucleus */}
      <mesh ref={inner} scale={0.36}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshBasicMaterial
          color={WHITE}
          transparent
          opacity={0.55}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Smooth high-segment Fresnel plasma/obsidian glass core */}
      <mesh ref={core}>
        <sphereGeometry args={[0.92, 64, 64]} />
        <shaderMaterial
          vertexShader={CORE_VERTEX_SHADER}
          fragmentShader={CORE_FRAGMENT_SHADER}
          uniforms={uniforms}
          transparent
        />
      </mesh>

      {/* Precision dotted neural meridian sphere */}
      <points ref={dotShell}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[shellPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color={CYAN}
          size={0.026}
          sizeAttenuation
          transparent
          opacity={0.48}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Outer machined radar tick ring */}
      <group rotation={[1.22, 0.14, 0.12]}>
        <lineSegments ref={tickRing} geometry={tickGeometry}>
          <lineBasicMaterial color={WHITE} transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} />
        </lineSegments>
      </group>

      {/* Sleek gyroscope ring A (cyan split arc) */}
      <group rotation={[1.18, 0.22, 0.18]}>
        <mesh>
          <torusGeometry args={[1.52, 0.0045, 8, 128]} />
          <meshBasicMaterial color={WHITE} transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <mesh ref={ringA}>
          <torusGeometry args={[1.52, 0.011, 10, 128, Math.PI * 0.72]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>

      {/* Sleek gyroscope ring B (emerald counter-arc) */}
      <group rotation={[-0.86, 0.48, -0.34]}>
        <mesh>
          <torusGeometry args={[1.86, 0.004, 8, 128]} />
          <meshBasicMaterial color={EMERALD} transparent opacity={0.12} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <mesh ref={ringB}>
          <torusGeometry args={[1.86, 0.01, 10, 128, Math.PI * 0.6]} />
          <meshBasicMaterial color={EMERALD} transparent opacity={0.86} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>

      {/* Hairline halo ring C */}
      <group rotation={[0.38, -0.92, 0.96]}>
        <mesh ref={ringC}>
          <torusGeometry args={[1.38, 0.006, 8, 128, Math.PI * 1.45]} />
          <meshBasicMaterial color={WHITE} transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>

      {/* Glowing orbital satellites */}
      <group ref={satellites} rotation={[0.28, 0, 0.16]}>
        {[
          [1.52, 0, 0, 0.28, CYAN],
          [-1.86, 0, 0, 0.24, EMERALD],
          [0, 0, 1.52, 0.2, WHITE],
        ].map(([x, y, z, scale, color], index) => (
          <group key={index} position={[x as number, y as number, z as number]}>
            <mesh>
              <sphereGeometry args={[0.036, 16, 16]} />
              <meshBasicMaterial color={WHITE} />
            </mesh>
            {glowDot ? (
              <sprite scale={[scale as number, scale as number, 1]}>
                <spriteMaterial
                  map={glowDot}
                  color={color as string}
                  transparent
                  opacity={0.95}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                />
              </sprite>
            ) : null}
          </group>
        ))}
      </group>

      {/* Subtle ambient depth dust */}
      <points ref={dust}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dustPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#d4d4d8"
          size={0.024}
          sizeAttenuation
          transparent
          opacity={0.42}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  )
}

export function CoreScene({ active = false, paused = false }: { active?: boolean; paused?: boolean }) {
  return (
    <Canvas
      dpr={[1, 2]}
      frameloop={paused ? 'never' : 'always'}
      camera={{ position: [0, 0, 6.4], fov: 38 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <CoreRig active={active} />
    </Canvas>
  )
}
