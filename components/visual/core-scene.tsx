'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const CYAN = '#22d3ee'
const VIOLET = '#34d399'
const VIOLET_DEEP = '#064e3b'
const PARTICLE_COUNT = 190

function useGlowTexture() {
  const texture = useMemo(() => {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) return null
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    gradient.addColorStop(0, 'rgba(52, 211, 153, 0.34)')
    gradient.addColorStop(0.35, 'rgba(34, 211, 238, 0.14)')
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, size, size)
    const next = new THREE.CanvasTexture(canvas)
    next.colorSpace = THREE.SRGBColorSpace
    return next
  }, [])

  useEffect(() => () => texture?.dispose(), [texture])

  return texture
}

function CoreRig({ active }: { active: boolean }) {
  const rig = useRef<THREE.Group>(null)
  const core = useRef<THREE.Mesh>(null)
  const inner = useRef<THREE.Mesh>(null)
  const shell = useRef<THREE.Mesh>(null)
  const halo = useRef<THREE.Mesh>(null)
  const ringA = useRef<THREE.Mesh>(null)
  const ringB = useRef<THREE.Mesh>(null)
  const ringC = useRef<THREE.Mesh>(null)
  const satellites = useRef<THREE.Group>(null)
  const points = useRef<THREE.Points>(null)
  const glowTexture = useGlowTexture()

  const positions = useMemo(() => {
    const array = new Float32Array(PARTICLE_COUNT * 3)
    for (let index = 0; index < PARTICLE_COUNT; index += 1) {
      const radius = 2.15 + Math.random() * 2.9
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      array[index * 3] = radius * Math.sin(phi) * Math.cos(theta)
      array[index * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.74
      array[index * 3 + 2] = radius * Math.cos(phi)
    }
    return array
  }, [])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const spin = active ? 1.7 : 1
    const ease = 1 - Math.exp(-dt * 4)

    if (rig.current) {
      rig.current.rotation.y = THREE.MathUtils.lerp(
        rig.current.rotation.y,
        state.pointer.x * 0.34 + Math.sin(t * 0.17) * 0.07,
        ease,
      )
      rig.current.rotation.x = THREE.MathUtils.lerp(rig.current.rotation.x, -state.pointer.y * 0.18, ease)
    }

    if (core.current) {
      core.current.rotation.y += dt * 0.24 * spin
      core.current.rotation.x += dt * 0.09 * spin
      core.current.scale.setScalar(1 + Math.sin(t * (active ? 2.3 : 1.25)) * (active ? 0.045 : 0.018))
    }

    if (inner.current) {
      inner.current.scale.setScalar(0.3 + Math.sin(t * (active ? 3.1 : 1.7)) * 0.035)
    }

    if (shell.current) {
      shell.current.rotation.y -= dt * 0.14 * spin
      shell.current.rotation.z += dt * 0.05 * spin
    }

    if (ringA.current) ringA.current.rotation.z += dt * 0.36 * spin
    if (ringB.current) ringB.current.rotation.z -= dt * 0.24 * spin
    if (ringC.current) ringC.current.rotation.z += dt * 0.16 * spin
    if (satellites.current) satellites.current.rotation.y += dt * 0.5 * spin

    if (points.current) {
      points.current.rotation.y -= dt * 0.03
      points.current.rotation.x = Math.sin(t * 0.11) * 0.06
    }

    if (halo.current) {
      const material = halo.current.material as THREE.MeshBasicMaterial
      material.opacity = THREE.MathUtils.lerp(material.opacity, active ? 0.72 : 0.52, ease)
    }
  })

  return (
    <group ref={rig}>
      {glowTexture ? (
        <mesh ref={halo} position={[0, 0, -1.5]} scale={5.4}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={glowTexture}
            transparent
            opacity={0.55}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ) : null}

      <mesh ref={core}>
        <icosahedronGeometry args={[0.9, 1]} />
        <meshStandardMaterial
          color={VIOLET_DEEP}
          emissive={VIOLET}
          emissiveIntensity={active ? 0.55 : 0.38}
          roughness={0.22}
          metalness={0.72}
          flatShading
        />
      </mesh>

      <mesh ref={shell}>
        <icosahedronGeometry args={[1.28, 1]} />
        <meshBasicMaterial color={CYAN} wireframe transparent opacity={0.15} />
      </mesh>

      <mesh ref={inner} scale={0.3}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshBasicMaterial
          color={CYAN}
          transparent
          opacity={0.6}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      <group rotation={[1.18, 0.18, 0.22]}>
        <mesh ref={ringA}>
          <torusGeometry args={[1.74, 0.011, 8, 120, Math.PI * 1.32]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.72} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>

      <group rotation={[-0.92, 0.5, -0.32]}>
        <mesh ref={ringB}>
          <torusGeometry args={[2.08, 0.009, 8, 120, Math.PI * 1.05]} />
          <meshBasicMaterial color={VIOLET} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>

      <group rotation={[0.42, -0.85, 1.08]}>
        <mesh ref={ringC}>
          <torusGeometry args={[1.44, 0.008, 8, 120, Math.PI * 1.64]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.38} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>

      <group ref={satellites} rotation={[0.22, 0, 0]}>
        <mesh position={[1.74, 0, 0]}>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshBasicMaterial color={CYAN} />
        </mesh>
        <mesh position={[-1.74, 0, 0]}>
          <sphereGeometry args={[0.038, 16, 16]} />
          <meshBasicMaterial color={VIOLET} />
        </mesh>
        <mesh position={[0, 0, 2.08]}>
          <sphereGeometry args={[0.042, 16, 16]} />
          <meshBasicMaterial color={CYAN} />
        </mesh>
      </group>

      <points ref={points}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#d4d4d8"
          size={0.032}
          sizeAttenuation
          transparent
          opacity={0.62}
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
      dpr={[1, 1.5]}
      frameloop={paused ? 'never' : 'always'}
      camera={{ position: [0, 0, 7], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <ambientLight intensity={0.42} />
      <pointLight position={[3.6, 2.6, 4.2]} intensity={20} color={CYAN} />
      <pointLight position={[-4.2, -2.2, 2.6]} intensity={16} color={VIOLET} />
      <directionalLight position={[0, 4, 6]} intensity={0.7} color="#ffffff" />
      <CoreRig active={active} />
    </Canvas>
  )
}
