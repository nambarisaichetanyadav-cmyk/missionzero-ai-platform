'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { NETWORK_IDENTITY, type NetworkAgentId, type NetworkNode } from '@/lib/agent-network'

export type NetworkLabelRefs = { current: Partial<Record<NetworkAgentId, HTMLDivElement | null>> }

const POSITIONS: Record<NetworkAgentId, [number, number, number]> = {
  orchestrator: [0, 0.25, 0],
  research: [-2.45, 0.9, 0.12],
  creation: [2.45, 0.9, 0.12],
  verification: [0, -1.72, 0.4],
}

const RADIUS: Record<NetworkAgentId, number> = {
  orchestrator: 0.48,
  research: 0.29,
  creation: 0.29,
  verification: 0.29,
}

const LABEL_OFFSET: Record<NetworkAgentId, number> = {
  orchestrator: 46,
  research: 34,
  creation: 34,
  verification: 34,
}

const ERROR_COLOR = '#f87171'

function useRadialGlowTexture() {
  const texture = useMemo(() => {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const half = size / 2
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half)
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)')
    gradient.addColorStop(0.24, 'rgba(255, 255, 255, 0.34)')
    gradient.addColorStop(0.58, 'rgba(255, 255, 255, 0.06)')
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }, [])

  useEffect(() => () => texture?.dispose(), [texture])
  return texture
}

const NODE_VERTEX_SHADER = /* glsl */ `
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

const NODE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uColor;

  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.0);
    float rim = pow(1.0 - ndotv, 4.2);

    vec3 p = normalize(vLocalPos);
    float shimmer = sin(p.x * 5.0 + p.y * 4.0 + uTime * 1.6) * 0.5 + 0.5;
    float spec = pow(clamp(dot(normalize(vNormal), normalize(vec3(0.45, 0.72, 0.6))), 0.0, 1.0), 22.0);

    vec3 darkCore = uColor * 0.09 + vec3(0.02, 0.025, 0.035);
    vec3 col = darkCore + uColor * (0.28 * shimmer + fresnel * (0.95 + uIntensity * 0.55));
    col += vec3(1.0) * (rim * 0.6 + spec * 0.75);

    float alpha = mix(0.88, 1.0, fresnel);
    gl_FragColor = vec4(col, alpha);
  }
`

function CameraRig() {
  const camera = useThree((state) => state.camera)
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)

  useEffect(() => {
    const aspect = width / Math.max(1, height)
    const z = aspect < 1.35 ? 7.2 + (1.35 - aspect) * 4.4 : 7.0
    camera.position.set(0, 0, z)
    camera.lookAt(0, 0, 0)
  }, [camera, width, height])

  return null
}

function Connection({
  node,
  paused,
  glowTexture,
}: {
  node: NetworkNode
  paused: boolean
  glowTexture: THREE.CanvasTexture | null
}) {
  const color = node.state === 'error' ? ERROR_COLOR : NETWORK_IDENTITY[node.id].color
  const pulseA = useRef<THREE.Sprite>(null)
  const pulseB = useRef<THREE.Sprite>(null)
  const coreMat = useRef<THREE.MeshBasicMaterial>(null)
  const sheathMat = useRef<THREE.MeshBasicMaterial>(null)

  const { curve, coreGeo, sheathGeo } = useMemo(() => {
    const start = new THREE.Vector3(...POSITIONS.orchestrator)
    const end = new THREE.Vector3(...POSITIONS[node.id])
    const midpoint = start.clone().add(end).multiplyScalar(0.5)
    const direction = end.clone().sub(start)
    const bend = new THREE.Vector3(-direction.y, direction.x, 0.35).normalize().multiplyScalar(0.45)
    const nextCurve = new THREE.QuadraticBezierCurve3(start, midpoint.add(bend), end)
    return {
      curve: nextCurve,
      coreGeo: new THREE.TubeGeometry(nextCurve, 44, 0.0085, 6, false),
      sheathGeo: new THREE.TubeGeometry(nextCurve, 44, 0.026, 6, false),
    }
  }, [node.id])

  useEffect(
    () => () => {
      coreGeo.dispose()
      sheathGeo.dispose()
    },
    [coreGeo, sheathGeo],
  )

  const targetCore =
    node.state === 'executing' ? 0.95 : node.state === 'queued' ? 0.55 : node.state === 'done' ? 0.5 : node.state === 'error' ? 0.45 : 0.24
  const targetSheath = node.state === 'executing' ? 0.28 : node.state === 'queued' ? 0.14 : node.state === 'done' ? 0.12 : 0.055

  useFrame((state, delta) => {
    if (paused) return
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const ease = 1 - Math.exp(-dt * 5)

    if (coreMat.current) coreMat.current.opacity = THREE.MathUtils.lerp(coreMat.current.opacity, targetCore, ease)
    if (sheathMat.current) sheathMat.current.opacity = THREE.MathUtils.lerp(sheathMat.current.opacity, targetSheath, ease)

    const speed = node.state === 'executing' ? 0.58 : node.state === 'queued' ? 0.28 : 0.12
    const activeFlow = node.state === 'executing' || node.state === 'queued' || node.state === 'done'
    const baseSize = activeFlow ? 0.34 : 0.18

    if (pulseA.current) {
      curve.getPointAt((t * speed) % 1, pulseA.current.position)
      const s = baseSize * (0.9 + Math.sin(t * 5) * 0.15)
      pulseA.current.scale.set(s, s, 1)
    }
    if (pulseB.current) {
      curve.getPointAt((t * speed + 0.5) % 1, pulseB.current.position)
      const s = baseSize * 0.78 * (0.9 + Math.cos(t * 4) * 0.15)
      pulseB.current.scale.set(s, s, 1)
    }
  })

  return (
    <group>
      <mesh geometry={sheathGeo}>
        <meshBasicMaterial
          ref={sheathMat}
          color={color}
          transparent
          opacity={0.08}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh geometry={coreGeo}>
        <meshBasicMaterial
          ref={coreMat}
          color={color}
          transparent
          opacity={0.28}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      {glowTexture ? (
        <>
          <sprite ref={pulseA} scale={[0.22, 0.22, 1]}>
            <spriteMaterial
              map={glowTexture}
              color={color}
              transparent
              opacity={node.state === 'executing' ? 1 : 0.6}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
          <sprite ref={pulseB} scale={[0.16, 0.16, 1]}>
            <spriteMaterial
              map={glowTexture}
              color="#ffffff"
              transparent
              opacity={node.state === 'executing' ? 0.85 : 0.32}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        </>
      ) : null}
    </group>
  )
}

function AgentNode({
  node,
  hovered,
  paused,
  glowTexture,
  onHover,
  onGroup,
}: {
  node: NetworkNode
  hovered: boolean
  paused: boolean
  glowTexture: THREE.CanvasTexture | null
  onHover: (id: NetworkAgentId | null) => void
  onGroup: (id: NetworkAgentId, group: THREE.Group | null) => void
}) {
  const group = useRef<THREE.Group | null>(null)
  const outerRing = useRef<THREE.Mesh>(null)
  const innerRing = useRef<THREE.Mesh>(null)
  const dotShell = useRef<THREE.Points>(null)
  const bloom = useRef<THREE.Sprite>(null)
  const outerMat = useRef<THREE.MeshBasicMaterial>(null)
  const innerMat = useRef<THREE.MeshBasicMaterial>(null)

  const color = node.state === 'error' ? ERROR_COLOR : NETWORK_IDENTITY[node.id].color
  const radius = RADIUS[node.id]
  const isOrchestrator = node.id === 'orchestrator'
  const executing = node.state === 'executing'
  const active = executing || node.state === 'queued'

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: executing ? 1 : 0.25 },
      uColor: { value: new THREE.Color(color) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    uniforms.uColor.value.set(color)
  }, [color, uniforms])

  // Subtle dotted meridian shell for the central Orchestrator node
  const meridianPositions = useMemo(() => {
    if (!isOrchestrator) return null
    const coords: number[] = []
    const r = radius * 1.42
    for (let i = 1; i < 8; i += 1) {
      const phi = (i / 8) * Math.PI
      const count = Math.max(8, Math.round(18 * Math.sin(phi)))
      for (let j = 0; j < count; j += 1) {
        const theta = (j / count) * Math.PI * 2
        coords.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta))
      }
    }
    return new Float32Array(coords)
  }, [isOrchestrator, radius])

  useFrame((state, delta) => {
    if (paused) return
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const ease = 1 - Math.exp(-dt * 6)

    uniforms.uTime.value = t
    const targetIntensity = executing ? 1.2 : hovered ? 1.0 : node.state === 'done' ? 0.65 : active ? 0.55 : 0.2
    uniforms.uIntensity.value = THREE.MathUtils.lerp(uniforms.uIntensity.value, targetIntensity, ease)

    if (group.current) {
      const base = hovered ? 1.16 : executing ? 1.06 : 1
      const scale = executing ? base * (1 + Math.sin(t * 3.1) * 0.025) : base
      group.current.scale.setScalar(THREE.MathUtils.lerp(group.current.scale.x, scale, ease))
    }

    if (outerRing.current) outerRing.current.rotation.z += dt * (executing ? 1.35 : hovered ? 0.75 : 0.28)
    if (innerRing.current) innerRing.current.rotation.z -= dt * (executing ? 1.1 : hovered ? 0.6 : 0.22)
    if (dotShell.current) dotShell.current.rotation.y += dt * (executing ? 0.45 : 0.14)

    if (outerMat.current) {
      const target = executing ? 0.95 : hovered ? 0.85 : node.state === 'done' ? 0.6 : 0.35
      outerMat.current.opacity = THREE.MathUtils.lerp(outerMat.current.opacity, target, ease)
    }
    if (innerMat.current) {
      const target = executing ? 0.7 : hovered ? 0.55 : 0.22
      innerMat.current.opacity = THREE.MathUtils.lerp(innerMat.current.opacity, target, ease)
    }
    if (bloom.current) {
      const mat = bloom.current.material as THREE.SpriteMaterial
      const targetOp = executing ? 0.88 + Math.sin(t * 3) * 0.1 : hovered ? 0.78 : node.state === 'done' ? 0.52 : 0.36
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOp, ease)
      const glowSize = radius * (executing ? 5.6 : hovered ? 5.2 : 4.4)
      bloom.current.scale.set(glowSize, glowSize, 1)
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
      {/* True feathered radial glow sprite — zero hard circle edge */}
      {glowTexture ? (
        <sprite ref={bloom} position={[0, 0, -0.15]} scale={[radius * 4.4, radius * 4.4, 1]}>
          <spriteMaterial
            map={glowTexture}
            color={isOrchestrator ? '#34d399' : color}
            transparent
            opacity={0.36}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      ) : null}

      {/* Tiny luminous inner core */}
      <mesh>
        <sphereGeometry args={[radius * 0.28, 16, 16]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.65} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>

      {/* Smooth Fresnel obsidian-glass sphere */}
      <mesh
        onPointerOver={(event) => {
          event.stopPropagation()
          onHover(node.id)
        }}
        onPointerOut={() => onHover(null)}
      >
        <sphereGeometry args={[radius, 48, 48]} />
        <shaderMaterial
          vertexShader={NODE_VERTEX_SHADER}
          fragmentShader={NODE_FRAGMENT_SHADER}
          uniforms={uniforms}
          transparent
        />
      </mesh>

      {/* Dotted neural meridian shell for Orchestrator */}
      {meridianPositions ? (
        <points ref={dotShell}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[meridianPositions, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color="#34d399"
            size={0.025}
            sizeAttenuation
            transparent
            opacity={0.55}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      ) : null}

      {/* Precision gyroscope outer arc */}
      <group rotation={[Math.PI / 2.35, 0.16, 0]}>
        <mesh>
          <torusGeometry args={[radius * 1.62, 0.004, 8, 96]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <mesh ref={outerRing}>
          <torusGeometry args={[radius * 1.62, 0.012, 8, 96, Math.PI * 0.85]} />
          <meshBasicMaterial
            ref={outerMat}
            color={color}
            transparent
            opacity={0.4}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>

      {/* Counter-tilted inner precision ring */}
      <group rotation={[-Math.PI / 3.1, -0.42, 0.3]}>
        <mesh ref={innerRing}>
          <torusGeometry args={[radius * 1.32, 0.007, 8, 84, Math.PI * 1.15]} />
          <meshBasicMaterial
            ref={innerMat}
            color={isOrchestrator ? '#34d399' : '#e4e4e7'}
            transparent
            opacity={0.25}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>
    </group>
  )
}

function ParticleField() {
  const points = useRef<THREE.Points>(null)

  const positions = useMemo(() => {
    const count = 120
    const array = new Float32Array(count * 3)
    for (let index = 0; index < count; index += 1) {
      array[index * 3] = (Math.random() - 0.5) * 11
      array[index * 3 + 1] = (Math.random() - 0.5) * 6.2
      array[index * 3 + 2] = -2.4 + Math.random() * 3.4
    }
    return array
  }, [])

  useFrame((_state, delta) => {
    if (points.current) points.current.rotation.z += Math.min(delta, 0.05) * 0.015
  })

  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#d4d4d8"
        size={0.024}
        sizeAttenuation
        transparent
        opacity={0.38}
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
  const glowTexture = useRadialGlowTexture()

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
          <Connection key={node.id} node={node} paused={paused} glowTexture={glowTexture} />
        ))}
      <ParticleField />
      {nodes.map((node) => (
        <AgentNode
          key={node.id}
          node={node}
          hovered={hovered === node.id}
          paused={paused}
          glowTexture={glowTexture}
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
      dpr={[1, 2]}
      frameloop={paused ? 'never' : 'always'}
      camera={{ position: [0, 0, 7.0], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <CameraRig />
      <NetworkRig nodes={nodes} paused={paused} labelRefs={labelRefs} />
    </Canvas>
  )
}
