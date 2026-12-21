import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { buildMotor } from './buildMotor'
import type { MotorDrawing } from './models'
import styles from './MotorModel.module.css'

export type CameraView = 'iso' | 'acople' | 'ventilador' | 'lateral' | 'superior'

export interface MotorViewerProps {
  drawing: MotorDrawing
  /** RPM actuales de la simulación; se leen en cada cuadro sin volver a pintar React. */
  rpmRef: { readonly current: number }
  /** Fracción de la velocidad real con la que se dibuja el giro (1 = tiempo real). */
  speedFactor: number
  cutaway: boolean
  /** Vista pedida; `nonce` permite repetir la misma vista. */
  view: { name: CameraView; nonce: number }
  autoRotate: boolean
  onError: (message: string) => void
}

const VIEW_POSITIONS: Record<CameraView, [number, number, number]> = {
  iso: [2.5, 1.75, 2.75],
  acople: [3.3, 0.6, 0],
  ventilador: [-3.3, 0.6, 0],
  lateral: [0, 0.65, 3.6],
  superior: [0.05, 3.8, 0.01],
}

/** Visor 3D del motor: girar con arrastre, acercar con la rueda y desplazar con clic derecho. */
export default function MotorViewer({
  drawing,
  rpmRef,
  speedFactor,
  cutaway,
  view,
  autoRotate,
  onError,
}: MotorViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<{
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    target: THREE.Vector3
    setCut: (on: boolean) => void
  } | null>(null)
  const speedFactorRef = useRef(speedFactor)
  const cutawayRef = useRef(cutaway)
  const autoRotateRef = useRef(autoRotate)
  const [hoverPart, setHoverPart] = useState<{ name: string; x: number; y: number } | null>(null)

  useEffect(() => {
    speedFactorRef.current = speedFactor
    cutawayRef.current = cutaway
    autoRotateRef.current = autoRotate
  }, [speedFactor, cutaway, autoRotate])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      onError(
        'Este navegador no permite gráficos 3D (WebGL). Los parámetros simulados siguen disponibles.',
      )
      return undefined
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.localClippingEnabled = true
    renderer.domElement.className = styles.canvas
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 50)
    const model = buildMotor(drawing)
    scene.add(model.root)
    const target = model.center.clone()

    // Luces: ambiente suave del cielo y el piso, luz principal y una de contraluz.
    scene.add(new THREE.HemisphereLight('#f2f6fb', '#3a4450', 1.4))
    const key = new THREE.DirectionalLight('#ffffff', 2.6)
    key.position.set(3, 5, 4)
    scene.add(key)
    const rim = new THREE.DirectionalLight('#91d9ea', 0.8)
    rim.position.set(-4, 2, -3)
    scene.add(rim)

    // Piso con cuadrícula de 10 cm.
    const grid = new THREE.GridHelper(4, 40, '#7f7f7f', '#c6d2e1')
    grid.position.y = -0.041
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material]
    gridMaterials.forEach((mat) => {
      mat.transparent = true
      mat.opacity = 0.45
    })
    scene.add(grid)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = 0.6
    controls.maxDistance = 8
    controls.maxPolarAngle = Math.PI * 0.95
    controls.target.copy(target)
    camera.position.set(...VIEW_POSITIONS.iso).add(new THREE.Vector3(target.x, 0, 0))
    controls.update()

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)
    const setCut = (on: boolean) => {
      model.cutMaterials.forEach((mat) => {
        mat.clippingPlanes = on ? [clipPlane] : null
        mat.needsUpdate = true
      })
    }

    sceneRef.current = { camera, controls, target, setCut }
    setCut(cutawayRef.current)
    controls.autoRotate = autoRotateRef.current

    const resize = () => {
      const { clientWidth, clientHeight } = host
      if (!clientWidth || !clientHeight) return
      renderer.setSize(clientWidth, clientHeight, false)
      camera.aspect = clientWidth / clientHeight
      camera.updateProjectionMatrix()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(host)

    // Nombre de la pieza bajo el puntero.
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let pendingPick: { x: number; y: number } | null = null
    const onPointerMove = (event: PointerEvent) => {
      const box = renderer.domElement.getBoundingClientRect()
      pendingPick = { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    const onPointerLeave = () => {
      pendingPick = null
      setHoverPart(null)
    }
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerleave', onPointerLeave)

    const pick = () => {
      if (!pendingPick) return
      const { x, y } = pendingPick
      pendingPick = null
      const { clientWidth, clientHeight } = renderer.domElement
      pointer.set((x / clientWidth) * 2 - 1, -(y / clientHeight) * 2 + 1)
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(model.pickables, false)
      // En corte, se ignora lo que quedó del lado recortado.
      const hit = hits.find((h) => {
        const mat = (h.object as THREE.Mesh).material as THREE.Material
        return !mat.clippingPlanes?.length || h.point.z <= 0.001
      })
      const name = hit?.object.userData.parte as string | undefined
      setHoverPart(name ? { name, x, y } : null)
    }

    const clock = new THREE.Clock()
    let angle = 0
    let frame = 0
    const loop = () => {
      frame = requestAnimationFrame(loop)
      const dt = Math.min(clock.getDelta(), 0.1)
      // Giro del rotor: RPM → rad/s, escalado para que el ojo lo pueda seguir.
      angle -= ((rpmRef.current * 2 * Math.PI) / 60) * dt * speedFactorRef.current
      model.rotor.rotation.x = angle % (Math.PI * 2)
      controls.update()
      pick()
      renderer.render(scene, camera)
    }
    loop()

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave)
      controls.dispose()
      model.dispose()
      grid.geometry.dispose()
      gridMaterials.forEach((mat) => mat.dispose())
      renderer.dispose()
      renderer.domElement.remove()
      sceneRef.current = null
    }
  }, [drawing, rpmRef, onError])

  useEffect(() => {
    sceneRef.current?.setCut(cutaway)
  }, [cutaway])

  useEffect(() => {
    const current = sceneRef.current
    if (current) current.controls.autoRotate = autoRotate
  }, [autoRotate])

  useEffect(() => {
    const current = sceneRef.current
    if (!current) return
    const [x, y, z] = VIEW_POSITIONS[view.name]
    current.camera.position.set(x + current.target.x, y, z)
    current.controls.target.copy(current.target)
    current.controls.update()
  }, [view])

  return (
    <div ref={hostRef} className={styles.viewport}>
      {hoverPart ? (
        <span
          className={styles.partLabel}
          style={{ left: hoverPart.x + 14, top: hoverPart.y + 14 }}
          aria-hidden="true"
        >
          {hoverPart.name}
        </span>
      ) : null}
    </div>
  )
}
