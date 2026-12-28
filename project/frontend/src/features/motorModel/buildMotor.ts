import * as THREE from 'three'

import type { MotorDrawing } from './models'

/**
 * Modelo 3D de un motor de inducción horizontal con patas, armado con las cotas del plano.
 *
 * Ejes: `x` a lo largo del eje del motor (positivo hacia el lado del acople), `y` vertical (0 en
 * la base de las patas) y `z` hacia el lado de la caja de bornes. Unidades: metros.
 *
 * Las cotas del plano fijan el largo, la altura del eje, las patas, el eje, la chaveta, la caja de
 * bornes, las graseras y la placa base. El plano no acota el interior (estator, rotor, ventilador ni
 * rodamientos): esas piezas son ilustrativas y se rotulan así al pasar el puntero.
 */

export interface MotorModel {
  root: THREE.Group
  /** Piezas que giran con el eje (rotor, eje, chaveta, ventilador). */
  rotor: THREE.Group
  /** Materiales que se cortan en el modo «corte». */
  cutMaterials: THREE.Material[]
  /** Piezas que responden al puntero, con su nombre en `userData.parte`. */
  pickables: THREE.Object3D[]
  /** Centro aproximado del conjunto, para orientar la cámara. */
  center: THREE.Vector3
  dispose: () => void
}

const MM = 0.001

interface Palette {
  housing: string
  housingDark: string
  steel: string
  copper: string
  aluminium: string
  base: string
  black: string
  tape: string
}

const PALETTE: Palette = {
  housing: '#93a0ad',
  housingDark: '#6c7a88',
  steel: '#c3cad2',
  copper: '#b87333',
  aluminium: '#d9d9d9',
  base: '#4a5560',
  black: '#1d232b',
  tape: '#ffffff',
}

export function buildMotor(drawing: MotorDrawing): MotorModel {
  const c = drawing.cotas
  const disposables: { dispose: () => void }[] = []
  const cutMaterials: THREE.Material[] = []
  const pickables: THREE.Object3D[] = []

  function material(
    color: string,
    options: { cut?: boolean; metalness?: number; roughness?: number } = {},
  ) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness: options.metalness ?? 0.35,
      roughness: options.roughness ?? 0.55,
      side: options.cut ? THREE.DoubleSide : THREE.FrontSide,
    })
    disposables.push(mat)
    if (options.cut) cutMaterials.push(mat)
    return mat
  }

  function geometry<T extends THREE.BufferGeometry>(geo: T): T {
    disposables.push(geo)
    return geo
  }

  function mesh(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    parte: string,
    parent: THREE.Object3D,
    pick = true,
  ) {
    const m = new THREE.Mesh(geometry(geo), mat)
    m.userData.parte = parte
    parent.add(m)
    if (pick) pickables.push(m)
    return m
  }

  /** Cilindro a lo largo del eje x, entre `x0` y `x1`. */
  function axialCylinder(radius: number, x0: number, x1: number, segments = 48, open = false) {
    const geo = new THREE.CylinderGeometry(radius, radius, x1 - x0, segments, 1, open)
    geo.rotateZ(Math.PI / 2)
    geo.translate((x0 + x1) / 2, 0, 0)
    return geo
  }

  /** Superficie de revolución alrededor del eje x a partir de un perfil (x, radio). */
  function lathe(profile: [number, number][], segments = 64) {
    const points = profile.map(([x, r]) => new THREE.Vector2(r, x))
    const geo = new THREE.LatheGeometry(points, segments)
    // LatheGeometry gira alrededor de y: se lleva el eje de revolución a x.
    geo.rotateZ(-Math.PI / 2)
    return geo
  }

  const root = new THREE.Group()
  const axisY = c.alturaEje * MM

  // Grupo centrado en el eje del motor: lo que gira y las piezas de revolución.
  const axisGroup = new THREE.Group()
  axisGroup.position.y = axisY
  root.add(axisGroup)
  const rotor = new THREE.Group()
  axisGroup.add(rotor)

  // --- Posiciones a lo largo del eje (desde la línea de referencia del plano) ---------------
  const xNde = -c.ejeANde * MM // extremo de la tapa del ventilador
  const xShaftEnd = c.ejeADe * MM // extremo del eje
  const xDeShield = c.ejeAEscudoDe * MM // cara del escudo del lado del acople
  const xShoulder = xShaftEnd - c.salidaEje * MM // hombro del eje
  const xBodyNde = -0.52
  const xBodyDe = 0.52
  const coreRadius = 0.31
  const finRadius = 0.395

  const housingMat = material(PALETTE.housing, { cut: true })
  const housingDarkMat = material(PALETTE.housingDark, { cut: true })
  const steelMat = material(PALETTE.steel, { metalness: 0.8, roughness: 0.3 })
  const blackMat = material(PALETTE.black, { cut: true, metalness: 0.2, roughness: 0.8 })
  // Accesorios exteriores que se cortan con la carcasa (si no, quedarían flotando en el corte).
  const steelCutMat = material(PALETTE.steel, { cut: true, metalness: 0.8, roughness: 0.3 })

  // --- Carcasa con aletas de enfriamiento (TEFC) -----------------------------------------------
  mesh(axialCylinder(coreRadius, xBodyNde, xBodyDe, 64, true), housingMat, 'Carcasa', axisGroup)
  const finCount = 44
  const finLength = xBodyDe - xBodyNde - 0.04
  for (let i = 0; i < finCount; i += 1) {
    const angle = (i / finCount) * Math.PI * 2
    // Sin aletas abajo, donde la carcasa se apoya en las patas.
    if (Math.cos(angle) < -0.88) continue
    const height = finRadius - coreRadius
    const fin = mesh(
      new THREE.BoxGeometry(finLength, height, 0.012),
      housingMat,
      'Aletas de enfriamiento de la carcasa',
      axisGroup,
    )
    const r = coreRadius + height / 2 - 0.004
    fin.position.set((xBodyNde + xBodyDe) / 2, Math.cos(angle) * r, Math.sin(angle) * r)
    fin.rotation.x = angle
  }
  // Anillos de refuerzo en los extremos de la carcasa.
  for (const x of [xBodyNde + 0.015, xBodyDe - 0.015]) {
    mesh(axialCylinder(finRadius, x - 0.015, x + 0.015, 64), housingDarkMat, 'Carcasa', axisGroup)
  }

  // --- Escudo y tapa de rodamiento del lado del acople (DE) -----------------------------------
  mesh(
    lathe([
      [xBodyDe, coreRadius + 0.01],
      [xBodyDe + 0.04, coreRadius - 0.01],
      [xDeShield - 0.06, 0.2],
      [xDeShield - 0.02, 0.14],
      [xDeShield, 0.13],
    ]),
    housingMat,
    'Escudo del lado del acople (DE)',
    axisGroup,
  )
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2
    const rib = mesh(
      new THREE.BoxGeometry(0.12, 0.012, 0.12),
      housingMat,
      'Escudo del lado del acople (DE)',
      axisGroup,
    )
    rib.position.set(xBodyDe + 0.06, Math.cos(angle) * 0.24, Math.sin(angle) * 0.24)
    rib.rotation.x = angle
  }
  mesh(
    axialCylinder(0.1, xDeShield, xShoulder - 0.01, 48),
    housingDarkMat,
    'Tapa del rodamiento del lado del acople',
    axisGroup,
  )

  // --- Tapa del ventilador con rejilla (lado opuesto al acople, NDE) -------------------------
  const coverRadius = 0.4
  const xCoverStart = xBodyNde - 0.02
  mesh(
    axialCylinder(coverRadius, xNde, xCoverStart, 64, true),
    housingDarkMat,
    'Tapa del ventilador',
    axisGroup,
  )
  // Rejilla de entrada de aire: anillos y radios, con el ventilador visible detrás.
  const grille = new THREE.Group()
  grille.position.x = xNde
  axisGroup.add(grille)
  for (const [inner, outer] of [
    [0.06, 0.09],
    [0.14, 0.17],
    [0.22, 0.25],
    [0.3, 0.33],
    [0.37, 0.4],
  ]) {
    const ring = mesh(
      new THREE.RingGeometry(inner, outer, 64),
      housingDarkMat,
      'Rejilla de la tapa del ventilador',
      grille,
    )
    ring.rotation.y = -Math.PI / 2
  }
  for (let i = 0; i < 8; i += 1) {
    const spoke = mesh(
      new THREE.BoxGeometry(0.012, 0.34, 0.03),
      housingDarkMat,
      'Rejilla de la tapa del ventilador',
      grille,
    )
    const angle = (i / 8) * Math.PI * 2
    spoke.position.set(0, Math.cos(angle) * 0.23, Math.sin(angle) * 0.23)
    spoke.rotation.x = angle
  }
  // Escudo del lado opuesto, detrás del ventilador.
  mesh(
    lathe([
      [xBodyNde, coreRadius + 0.01],
      [xBodyNde - 0.04, 0.26],
      [xBodyNde - 0.06, 0.12],
    ]),
    housingMat,
    'Escudo del lado opuesto al acople (NDE)',
    axisGroup,
  )

  // --- Interior: estator y devanados (ilustrativos; el plano no los acota) -------------------
  const statorMat = material('#6d7784', { cut: true, metalness: 0.6, roughness: 0.45 })
  const copperMat = material(PALETTE.copper, { cut: true, metalness: 0.7, roughness: 0.35 })
  const xCore0 = -0.34
  const xCore1 = 0.34
  mesh(
    lathe([
      [xCore0, 0.205],
      [xCore0, coreRadius - 0.005],
      [xCore1, coreRadius - 0.005],
      [xCore1, 0.205],
      [xCore0, 0.205],
    ]),
    statorMat,
    'Núcleo del estator (ilustrativo)',
    axisGroup,
  )
  for (const x of [xCore0 - 0.05, xCore1 + 0.05]) {
    const turns = mesh(
      new THREE.TorusGeometry(0.255, 0.045, 16, 64),
      copperMat,
      'Cabezas de bobina del estator (ilustrativo)',
      axisGroup,
    )
    turns.rotation.y = Math.PI / 2
    turns.scale.set(1, 1, 1.3)
    turns.position.x = x
  }

  // --- Rotor de jaula, eje, chaveta y ventilador: giran juntos -------------------------------
  const rotorMat = material('#8a939e', { metalness: 0.6, roughness: 0.4 })
  const barMat = material(PALETTE.aluminium, { metalness: 0.7, roughness: 0.3 })
  mesh(axialCylinder(0.195, xCore0, xCore1, 48), rotorMat, 'Rotor de jaula (ilustrativo)', rotor)
  const bars = 28
  for (let i = 0; i < bars; i += 1) {
    const angle = (i / bars) * Math.PI * 2
    const bar = mesh(
      new THREE.BoxGeometry(xCore1 - xCore0, 0.014, 0.018),
      barMat,
      'Barras de la jaula del rotor (ilustrativo)',
      rotor,
    )
    bar.position.set(0, Math.cos(angle) * 0.195, Math.sin(angle) * 0.195)
    bar.rotation.x = angle
  }
  for (const x of [xCore0 - 0.012, xCore1 + 0.012]) {
    mesh(
      axialCylinder(0.198, x - 0.012, x + 0.012, 48),
      barMat,
      'Anillo de cortocircuito del rotor (ilustrativo)',
      rotor,
    )
  }
  // Eje: Ø del plano en la salida; más grueso en el interior.
  const shaftRadius = (c.diametroEje / 2) * MM
  mesh(axialCylinder(shaftRadius * 1.4, -0.6, 0.6, 32), steelMat, 'Eje', rotor)
  mesh(
    axialCylinder(shaftRadius, xNde + 0.08, xShaftEnd, 48),
    steelMat,
    `Eje (Ø${c.diametroEje} mm, salida de ${c.salidaEje} mm)`,
    rotor,
  )
  // Chaveta del plano (ancho × alto), sobre la salida del eje.
  const keyLength = c.largoChaveta * MM
  const key = mesh(
    new THREE.BoxGeometry(keyLength, c.altoChaveta * MM, c.anchoChaveta * MM),
    material('#9aa3ad', { metalness: 0.8, roughness: 0.3 }),
    `Chaveta (${c.anchoChaveta} × ${c.altoChaveta} mm)`,
    rotor,
  )
  key.position.set(xShaftEnd - 0.02 - keyLength / 2, shaftRadius, 0)
  // Cinta reflectiva en la cara del eje: la que usa el tacómetro óptico; deja ver el giro.
  const tapeMat = material(PALETTE.tape, { metalness: 0, roughness: 0.2 })
  const tape = mesh(
    new THREE.PlaneGeometry(0.045, 0.02),
    tapeMat,
    'Cinta reflectiva del tacómetro',
    rotor,
  )
  tape.rotation.y = Math.PI / 2
  tape.position.set(xShaftEnd + 0.0008, shaftRadius * 0.55, 0)
  const stripe = mesh(
    new THREE.BoxGeometry(0.05, 0.004, 0.02),
    tapeMat,
    'Cinta reflectiva del tacómetro',
    rotor,
  )
  stripe.position.set(xShoulder + 0.03, 0, -shaftRadius)
  stripe.rotation.x = Math.PI / 2

  // Ventilador exterior de enfriamiento, dentro de la tapa (ilustrativo).
  const fanMat = material('#3b4652', { metalness: 0.3, roughness: 0.6 })
  const fan = new THREE.Group()
  fan.position.x = xNde + 0.1
  rotor.add(fan)
  mesh(
    axialCylinder(0.09, -0.04, 0.04, 32),
    fanMat,
    'Ventilador de enfriamiento (ilustrativo)',
    fan,
  )
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2
    const blade = mesh(
      new THREE.BoxGeometry(0.07, 0.27, 0.012),
      fanMat,
      'Ventilador de enfriamiento (ilustrativo)',
      fan,
    )
    blade.position.set(0, Math.cos(angle) * 0.22, Math.sin(angle) * 0.22)
    blade.rotation.x = angle
    blade.rotateY(0.45)
  }
  // Fondo oscuro detrás del ventilador: hace legible la rejilla.
  const backdrop = mesh(
    new THREE.CircleGeometry(coverRadius - 0.01, 64),
    blackMat,
    'Tapa del ventilador',
    axisGroup,
    false,
  )
  backdrop.rotation.y = -Math.PI / 2
  backdrop.position.x = xCoverStart - 0.005

  // Rodamientos (ilustrativos), visibles en corte.
  for (const x of [xBodyNde - 0.03, xDeShield - 0.03]) {
    const bearing = mesh(
      new THREE.TorusGeometry(shaftRadius * 1.25, 0.022, 12, 40),
      steelMat,
      'Rodamiento (ilustrativo)',
      axisGroup,
    )
    bearing.rotation.y = Math.PI / 2
    bearing.position.x = x
  }

  // --- Accesorios sobre la carcasa -----------------------------------------------------------
  const topY = axisY + finRadius
  // Cáncamo de izaje, en la línea de referencia del plano.
  const eye = new THREE.Group()
  eye.position.set(0, topY, 0)
  root.add(eye)
  mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 0.04, 24),
    housingDarkMat,
    'Cáncamo de izaje',
    eye,
  ).position.y = 0.02
  const ring = mesh(new THREE.TorusGeometry(0.05, 0.016, 12, 32), steelMat, 'Cáncamo de izaje', eye)
  ring.position.y = 0.105

  // Graseras de los rodamientos (cotas del plano desde la línea de referencia).
  for (const [x, lado] of [
    [-c.graseraNde * MM, 'lado opuesto al acople'],
    [c.graseraDe * MM, 'lado del acople'],
  ] as const) {
    const fitting = new THREE.Group()
    fitting.position.set(x, topY, -0.12)
    root.add(fitting)
    mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.06, 12),
      steelMat,
      `Grasera del rodamiento, ${lado}`,
      fitting,
    ).position.y = 0.03
    mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.02, 6),
      material('#ffc20e', { metalness: 0.3, roughness: 0.5 }),
      `Grasera del rodamiento, ${lado}`,
      fitting,
    ).position.y = 0.07
  }

  // Caja de bornes principal, arriba hacia el lado +z; su tapa marca el alto total del plano.
  const boxTop = c.altoTotal * MM
  const boxBottom = topY - 0.04
  const boxHeight = boxTop - boxBottom
  const boxX0 = 0.24
  const boxX1 = 0.56
  const boxZ0 = -0.1
  const boxZ1 = 0.4
  const terminal = new THREE.Group()
  root.add(terminal)
  const boxMat = material(PALETTE.housing, { cut: true })
  const tb = mesh(
    new THREE.BoxGeometry(boxX1 - boxX0, boxHeight * 0.88, boxZ1 - boxZ0),
    boxMat,
    'Caja de bornes principal (6,6 kV)',
    terminal,
  )
  tb.position.set((boxX0 + boxX1) / 2, boxBottom + boxHeight * 0.44, (boxZ0 + boxZ1) / 2)
  const pedestal = mesh(
    new THREE.BoxGeometry(boxX1 - boxX0 - 0.06, boxBottom - (axisY + 0.2), 0.3),
    boxMat,
    'Base de la caja de bornes',
    terminal,
  )
  pedestal.position.set((boxX0 + boxX1) / 2, (boxBottom + axisY + 0.2) / 2, 0.1)
  const lid = mesh(
    new THREE.BoxGeometry(boxX1 - boxX0 + 0.02, boxHeight * 0.12, boxZ1 - boxZ0 + 0.02),
    housingDarkMat,
    'Tapa de la caja de bornes principal',
    terminal,
  )
  lid.position.set((boxX0 + boxX1) / 2, boxTop - boxHeight * 0.06, (boxZ0 + boxZ1) / 2)
  for (let i = 0; i < 4; i += 1) {
    for (const zSide of [boxZ0 - 0.012, boxZ1 + 0.012]) {
      const bolt = mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.02, 6),
        steelCutMat,
        'Tornillos de la tapa',
        terminal,
      )
      bolt.position.set(boxX0 + 0.04 + i * 0.08, boxTop - 0.02, zSide)
    }
  }
  // Entrada de cables, hacia abajo por el lado +z.
  const gland = mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.12, 24),
    blackMat,
    'Entrada del cable de potencia',
    terminal,
  )
  gland.position.set((boxX0 + boxX1) / 2, boxBottom + 0.02, boxZ1 - 0.08)

  // Caja de bornes del calefactor, en el costado +z.
  const heater = mesh(
    new THREE.BoxGeometry(0.16, 0.13, 0.07),
    boxMat,
    'Caja de bornes del calefactor',
    root,
  )
  heater.position.set(0.05, axisY + 0.2, finRadius - 0.02)

  // Placa de características.
  const plate = mesh(
    new THREE.PlaneGeometry(0.2, 0.12),
    material('#e8e8e8', { cut: true, metalness: 0.6, roughness: 0.4 }),
    `Placa: ${drawing.placa.potenciaKw} kW, ${drawing.placa.tensionV} V, ${drawing.placa.corrienteA} A, ${drawing.placa.frecuenciaHz} Hz, ${drawing.placa.polos} polos`,
    root,
  )
  plate.position.set(-0.2, axisY + 0.05, finRadius + 0.002)

  // --- Patas, placas base y pernos --------------------------------------------------------------
  const footMat = material(PALETTE.housingDark)
  const footLength = (c.largoPatas - c.agujerosPatasX) * MM
  const footWidth = c.anchoPata * MM
  const footThickness = c.espesorPata * MM
  const holeX = (c.agujerosPatasX / 2) * MM
  const holeZ = (c.agujerosPatasZ / 2) * MM
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const foot = new THREE.Group()
      foot.position.set(sx * holeX, 0, sz * holeZ)
      root.add(foot)
      const pad = mesh(
        new THREE.BoxGeometry(footLength, footThickness, footWidth),
        footMat,
        `Pata (agujero Ø${c.diametroAgujeroPata} mm)`,
        foot,
      )
      pad.position.y = footThickness / 2
      // Soporte de fundición entre la pata y la carcasa.
      const bracketHeight = 0.22
      const bracket = mesh(
        new THREE.BoxGeometry(footLength * 0.9, bracketHeight, 0.1),
        footMat,
        'Pata',
        foot,
      )
      bracket.position.set(0, footThickness + bracketHeight / 2, -sz * 0.045)
      // Perno de anclaje de la pata con tuerca hexagonal.
      const nut = mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.03, 6),
        steelMat,
        'Perno de la pata',
        foot,
      )
      nut.position.set(0, footThickness + 0.015, sz * 0.04)
      const stud = mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.06, 12),
        steelMat,
        'Perno de la pata',
        foot,
      )
      stud.position.set(0, footThickness + 0.03, sz * 0.04)
    }
  }
  // Perno de puesta a tierra en una pata.
  const earth = mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.05, 12),
    material('#00a54e', { metalness: 0.4, roughness: 0.5 }),
    'Perno de puesta a tierra',
    root,
  )
  earth.rotation.x = Math.PI / 2
  earth.position.set(holeX, footThickness / 2, holeZ + footWidth / 2 + 0.02)

  const baseMat = material(PALETTE.base, { metalness: 0.4, roughness: 0.7 })
  const plateLength = c.largoPlacaBase * MM
  const plateThickness = c.espesorPlacaBase * MM
  for (const sz of [-1, 1]) {
    const sole = mesh(
      new THREE.BoxGeometry(plateLength, plateThickness, 0.2),
      baseMat,
      `Placa base (${c.largoPlacaBase} mm)`,
      root,
    )
    sole.position.set(0, -plateThickness / 2, sz * holeZ)
    for (const sx of [-1, 1]) {
      const anchor = mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.028, 6),
        steelMat,
        `Perno de anclaje de la placa base (Ø${c.diametroPerno} mm)`,
        root,
      )
      anchor.position.set(sx * (c.agujerosPlacaBaseX / 2) * MM, 0.014, sz * holeZ)
    }
  }

  const center = new THREE.Vector3((xNde + xShaftEnd) / 2, axisY, 0)

  return {
    root,
    rotor,
    cutMaterials,
    pickables,
    center,
    dispose: () => disposables.forEach((item) => item.dispose()),
  }
}
