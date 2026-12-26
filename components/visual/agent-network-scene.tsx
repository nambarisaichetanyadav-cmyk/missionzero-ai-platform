'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { NETWORK_IDENTITY, type NetworkAgentId, type NetworkNode } from '@/lib/agent-network'

export type NetworkLabelRefs = { current: Partial<Record<NetworkAgentId, HTMLDivElement | null>> }

const POSITIONS: Record<NetworkAgentId, [number, number, number]> = {
  orchestrator: [0, 0.25, 0],
  research: [-2.45, 0.95, 0.15],
  creation: [2.45, 0.95, 0.15],
  verification: [0, -1.9, 0.5],
}

const RADIUS: Record<NetworkAgentId, number> = {
  orchestrator: 0.46,
  research: 0.27,
  creation: 0.27,
  verification: 0.27,
}

const LABEL_OFFSET: Record<NetworkAgentId, number> = {
  orchestrator: 34,
  research: 24,
  creation: 24,
  verification: 24,
}

const ERROR_COLOR = '#ff7285'

function CameraRig() {
  const camera = useThree((state) => state.camera)
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)

  useEffect(() => {
    const aspect = width / Math.max(1, height)
    const z = aspect < 1.35 ? 7.4 + (1.35 - aspect) * 4.6 : 7.4
    camera.position.set(0, 0, z)
    camera.lookAt(0, 0, 0)
  }, [camera, width, height])

  return null
}

function Connection({ node, paused }: { node: NetworkNode; paused: boolean }) {
  const color = node.state === 'error' ? ERROR_COLOR : NETWORK_IDENTITY[node.id].color
  const pulseA = useRef<THREE.Mesh>(null)
  const pulseB = useRef<THREE.Mesh>(null)
  const tubeMaterial = useRef<THREE.MeshBasicMaterial>(null)

  const { curve, geometry } = useMemo(() => {
    const start = new THREE.Vector3(...POSITIONS.orchestrator)
    const end = new THREE.Vector3(...POSITIONS[node.id])
    const midpoint = start.clone().add(end).multiplyScalar(0.5)
    const direction = end.clone().sub(start)
    const bend = new THREE.Vector3(-direction.y, direction.x, 0).normalize().multiplyScalar(0.42)
    const nextCurve = new THREE.QuadraticBezierCurve3(start, midpoint.add(bend), end)
    return { curve: nextCurve, geometry: new THREE.TubeGeometry(nextCurve, 36, 0.012, 6, false) }
  }, [node.id])

  useEffect(() => () => geometry.dispose(), [geometry])

  const targetOpacity =
    node.state === 'executing'
      ? 0.9
      : node.state === 'queued'
        ? 0.42
        : node.state === 'done'
          ? 0.4
          : node.state === 'error'
            ? 0.36
            : 0.13
  const flows = node.state === 'executing' || node.state === 'queued' || node.state === 'done'

  useFrame((state, delta) => {
    if (paused) return
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const ease = 1 - Math.exp(-dt * 5)

    if (tubeMaterial.current) {
      tubeMaterial.current.opacity = THREE.MathUtils.lerp(tubeMaterial.current.opacity, targetOpacity, ease)
    }

    const speed = node.state === 'executing' ? 0.5 : 0.2
    const pulseScale = node.state === 'executing' ? 1 : 0.65

    if (pulseA.current) {
      pulseA.current.visible = flows
      if (flows) {
        curve.getPointAt((t * speed) % 1, pulseA.current.position)
        pulseA.current.scale.setScalar(pulseScale * (0.85 + Math.sin(t * 6) * 0.2))
      }
    }
    if (pulseB.current) {
      pulseB.current.visible = flows
      if (flows) {
        curve.getPointAt((t * speed + 0.5) % 1, pulseB.current.position)
        pulseB.current.scale.setScalar(pulseScale * (0.85 + Math.sin(t * 6 + 1.6) * 0.2))
      }
    }
  })

  return (
    <group>
      <mesh geometry={geometry}>
        <meshBasicMaterial
          ref={tubeMaterial}
          color={color}
          transparent
          opacity={0.13}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh ref={pulseA} visible={false}>
        <sphereGeometry args={[0.055, 14, 14]} />
        <meshBasicMaterial color={color} transparent opacity={0.95} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh ref={pulseB} visible={false}>
        <sphereGeometry args={[0.04, 14, 14]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  )
}

function AgentNode({
  node,
  hovered,
  paused,
  onHover,
  onGroup,
}: {
  node: NetworkNode
  hovered: boolean
  paused: boolean
  onHover: (id: NetworkAgentId | null) => void
  onGroup: (id: NetworkAgentId, group: THREE.Group | null) => void
}) {
  const group = useRef<THREE.Group | null>(null)
  const ring = useRef<THREE.Mesh>(null)
  const halo = useRef<THREE.Mesh>(null)
  const sphereMaterial = useRef<THREE.MeshStandardMaterial>(null)
  const ringMaterial = useRef<THREE.MeshBasicMaterial>(null)

  const color = node.state === 'error' ? ERROR_COLOR : NETWORK_IDENTITY[node.id].color
  const radius = RADIUS[node.id]
  const executing = node.state === 'executing'
  const active = executing || node.state === 'queued'

  useFrame((state, delta) => {
    if (paused) return
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const ease = 1 - Math.exp(-dt * 6)

    if (group.current) {
      const target = hovered ? 1.22 : executing ? 1.08 : 1
      const withPulse = executing ? target * (1 + Math.sin(t * 3) * 0.028) : target
      group.current.scale.setScalar(THREE.MathUtils.lerp(group.current.scale.x, withPulse, ease))
    }

    if (ring.current) {
      ring.current.rotation.z += dt * (executing ? 1.5 : 0.3)
      const target = active ? 1 + Math.sin(t * 3.2) * 0.09 : 1
      ring.current.scale.setScalar(THREE.MathUtils.lerp(ring.current.scale.x, target, ease))
    }

    if (ringMaterial.current) {
      const target = executing ? 0.85 : node.state === 'queued' ? 0.5 : node.state === 'done' ? 0.45 : hovered ? 0.5 : 0.18
      ringMaterial.current.opacity = THREE.MathUtils.lerp(ringMaterial.current.opacity, target, ease)
    }

    if (sphereMaterial.current) {
      const target = executing ? 2.1 : node.state === 'error' ? 1.5 : hovered ? 1.3 : node.state === 'done' ? 1.05 : 0.7
      sphereMaterial.current.emissiveIntensity = THREE.MathUtils.lerp(sphereMaterial.current.emissiveIntensity, target, ease)
    }

    if (halo.current) {
      const material = halo.current.material as THREE.MeshBasicMaterial
      const target = executing
        ? 0.3 + Math.sin(t * 3) * 0.08
        : hovered
          ? 0.34
          : node.state === 'done'
            ? 0.16
            : active
              ? 0.14
              : 0.06
      material.opacity = THREE.MathUtils.lerp(material.opacity, target, ease)
      halo.current.scale.setScalar(executing ? 2.5 : hovered ? 2.3 : 2)
    }
  })

  return (
    <group
      ref={(element) => {
        group.current = element
        onGroup(node.id, element)
      }}
      position={POSITIONS[node.id]}
    >
      <mesh ref={halo} scale={2}>
        <sphereGeometry args={[radius * 1.7, 24, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.08} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>

      <mesh
        onPointerOver={(event) => {
          event.stopPropagation()
          onHover(node.id)
        }}
        onPointerOut={() => onHover(null)}
      >
        <sphereGeometry args={[radius, 32, 32]} />
        <meshStandardMaterial
          ref={sphereMaterial}
          color={color}
          emissive={color}
          emissiveIntensity={0.8}
          roughness={0.24}
          metalness={0.35}
        />
      </mesh>

      <mesh ref={ring} rotation={[Math.PI / 2.15, 0, 0]}>
        <torusGeometry args={[radius * 1.72, 0.016, 8, 72, Math.PI * 1.45]} />
        <meshBasicMaterial
          ref={ringMaterial}
          color={color}
          transparent
          opacity={0.25}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  )
}

function ParticleField() {
  const points = useRef<THREE.Points>(null)

  const positions = useMemo(() => {
    const count = 110
    const array = new Float32Array(count * 3)
    for (let index = 0; index < count; index += 1) {
      array[index * 3] = (Math.random() - 0.5) * 11
      array[index * 3 + 1] = (Math.random() - 0.5) * 6.4
      array[index * 3 + 2] = -2.6 + Math.random() * 3.6
    }
    return array
  }, [])

  useFrame((_state, delta) => {
    if (points.current) points.current.rotation.z += Math.min(delta, 0.05) * 0.02
  })

  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#8fc4ff"
        size={0.03}
        sizeAttenuation
        transparent
        opacity={0.5}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

function NetworkRig({
  nodes,
  paused,
  labelRefs,
}: {
  nodes: NetworkNode[]
  paused: boolean
  labelRefs: NetworkLabelRefs
}) {
  const rig = useRef<THREE.Group>(null)
  const groups = useRef<Partial<Record<NetworkAgentId, THREE.Group | null>>>({})
  const projected = useMemo(() => new THREE.Vector3(), [])
  const [hovered, setHovered] = useState<NetworkAgentId | null>(null)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)

  useFrame((state, delta) => {
    if (!rig.current) return
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime

    if (!paused) {
      const ease = 1 - Math.exp(-dt * 3.4)
      rig.current.rotation.y = THREE.MathUtils.lerp(
        rig.current.rotation.y,
        state.pointer.x * 0.24 + Math.sin(t * 0.19) * 0.07,
        ease,
      )
      rig.current.rotation.x = THREE.MathUtils.lerp(rig.current.rotation.x, -state.pointer.y * 0.12, ease)
    }

    for (const node of nodes) {
      const group = groups.current[node.id]
      const element = labelRefs.current[node.id]
      if (!group || !element) continue
      group.getWorldPosition(projected)
      projected.project(camera)
      const x = (projected.x * 0.5 + 0.5) * size.width
      const y = (-projected.y * 0.5 + 0.5) * size.height + LABEL_OFFSET[node.id]
      element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`
      if (element.style.opacity !== '1' && projected.z < 1) element.style.opacity = '1'
    }
  })

  return (
    <group ref={rig}>
      {nodes
        .filter((node) => node.id !== 'orchestrator')
        .map((node) => (
          <Connection key={node.id} node={node} paused={paused} />
        ))}
      <ParticleField />
      {nodes.map((node) => (
        <AgentNode
          key={node.id}
          node={node}
          hovered={hovered === node.id}
          paused={paused}
          onHover={setHovered}
          onGroup={(id, group) => {
            groups.current[id] = group
          }}
        />
      ))}
    </group>
  )
}

export function NetworkScene({
  nodes,
  paused = false,
  labelRefs,
}: {
  nodes: NetworkNode[]
  paused?: boolean
  labelRefs: NetworkLabelRefs
}) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={paused ? 'never' : 'always'}
      camera={{ position: [0, 0, 7.4], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <ambientLight intensity={0.75} />
      <pointLight position={[3.6, 3, 5]} intensity={26} color="#6fe6ff" />
      <pointLight position={[-3.8, -2.2, 4]} intensity={20} color="#9a7bff" />
      <directionalLight position={[0, 3, 6]} intensity={0.9} color="#ffffff" />
      <CameraRig />
      <NetworkRig nodes={nodes} paused={paused} labelRefs={labelRefs} />
    </Canvas>
  )
}
