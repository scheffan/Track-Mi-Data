import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import type { Group, Mesh, MeshBasicMaterial } from "three";
import type { Nodo } from "../modelo/arbol";
import { esBiometrico } from "../modelo/datos";
import { posicionCaida, type Vec3 } from "./disposicion";
import { COLOR_APAGADO, COLOR_FAMILIA } from "./colores";

interface Props {
  nodo: Nodo;
  posicion: Vec3;
  color: string;
  seleccionado: boolean;
  atenuado: boolean;
  mostrarEtiqueta: boolean;
  onSeleccionar: (id: string, agregar?: boolean) => void;
  /** Está en la lista de poda (se marca con un halo blanco). */
  enBolsa?: boolean;
  /** Ramas gruesas: si están abiertas y cuántas empresas tienen. */
  abierto?: boolean;
  conteo?: number;
}

const GRAVEDAD = 6;

function radioDe(n: Nodo): number {
  switch (n.nivel) {
    case "nucleo":
    case "tronco":
      return 0.42;
    case "dato":
      return 0.16 + Math.min(n.ramas.length, 8) * 0.025;
    case "grupo":
      return 0.34;
    case "rama":
      // Las empresas más críticas se ven más grandes.
      return 0.17 + (Math.min(n.prioridad, 30) / 30) * 0.2;
    case "hoja":
      return 0.1;
  }
}

export function Nodo3D({ nodo, posicion, color, seleccionado, atenuado, mostrarEtiqueta, onSeleccionar, abierto, conteo, enBolsa }: Props) {
  const grupo = useRef<Group>(null);
  const forma = useRef<Mesh>(null);
  const halo = useRef<MeshBasicMaterial>(null);
  const [hover, setHover] = useState(false);

  // Si ya estaba caído al cargar, arranca en el suelo, sin animación.
  const caida = useRef({ aterrizada: nodo.cae, velocidad: 0 });
  const inicial = nodo.cae ? posicionCaida(posicion) : posicion;

  const fijo = nodo.nivel === "nucleo" || nodo.nivel === "tronco";
  const esGrupo = nodo.nivel === "grupo";
  const biometrico = nodo.dato !== null && esBiometrico(nodo.dato);
  const radio = radioDe(nodo);
  const opacidad = nodo.cae ? 0.4 : atenuado ? 0.18 : 1;

  useFrame((estado, dt) => {
    const g = grupo.current;
    if (!g) return;
    const t = estado.clock.elapsedTime;

    if (halo.current) {
      // Los biométricos laten fuerte: son los datos que no podés cambiar.
      const base = enBolsa ? 0.3 : seleccionado ? 0.24 : biometrico ? 0.16 : 0.08;
      halo.current.opacity = atenuado || nodo.cae ? 0 : base + (biometrico ? Math.sin(t * 4) * 0.1 : 0);
    }

    if (nodo.cae) {
      const destino = posicionCaida(posicion);
      const c = caida.current;
      if (!c.aterrizada) {
        c.velocidad += GRAVEDAD * dt;
        g.position.y -= c.velocidad * dt;
        g.position.x += (destino[0] - g.position.x) * Math.min(1, dt * 1.2);
        g.position.z += (destino[2] - g.position.z) * Math.min(1, dt * 1.2);
        g.rotation.x += dt * 4;
        g.rotation.z += dt * 2.5;
        if (g.position.y <= destino[1]) {
          g.position.set(...destino);
          c.aterrizada = true;
        }
      }
      return;
    }

    // Si la demo se reinicia, vuelve a su lugar y puede volver a caer.
    caida.current.aterrizada = false;
    caida.current.velocidad = 0;
    g.rotation.x += (0 - g.rotation.x) * Math.min(1, dt * 3);
    g.rotation.z += (0 - g.rotation.z) * Math.min(1, dt * 3);

    g.position.x += (posicion[0] - g.position.x) * Math.min(1, dt * 3);
    g.position.y += (posicion[1] - g.position.y) * Math.min(1, dt * 3);
    g.position.z += (posicion[2] - g.position.z) * Math.min(1, dt * 3);
    const latido = 1 + Math.sin(t * 2 + posicion[0] * 3) * 0.06;
    g.scale.setScalar((seleccionado || hover ? 1.5 : 1) * latido);
    if (forma.current) forma.current.rotation.y += dt * 0.6;
  });

  const colorFinal = nodo.cae ? COLOR_APAGADO : color;
  const colorHalo = enBolsa ? "#ffffff" : biometrico ? COLOR_FAMILIA.biometrico : colorFinal;

  return (
    <group
      ref={grupo}
      position={inicial}
      onClick={(e) => {
        e.stopPropagation();
        onSeleccionar(nodo.id, e.ctrlKey || e.metaKey || e.shiftKey);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "auto";
      }}
    >
      <mesh ref={forma}>
        {fijo && <octahedronGeometry args={[radio, 0]} />}
        {nodo.nivel === "rama" && <octahedronGeometry args={[radio, 0]} />}
        {esGrupo && <icosahedronGeometry args={[radio, 0]} />}
        {nodo.nivel === "dato" && <dodecahedronGeometry args={[radio, 0]} />}
        {nodo.nivel === "hoja" && <sphereGeometry args={[radio, 12, 12]} />}
        <meshBasicMaterial color={colorFinal} toneMapped={false} wireframe={fijo || (esGrupo && !abierto)} transparent opacity={opacidad} />
      </mesh>
      <mesh>
        <sphereGeometry args={[radio * (biometrico ? 2.6 : 2), 16, 16]} />
        <meshBasicMaterial ref={halo} color={colorHalo} transparent opacity={0.08} toneMapped={false} depthWrite={false} />
      </mesh>
      {(mostrarEtiqueta || hover || seleccionado || fijo || esGrupo) && !(atenuado && !hover) && (
        <Html center distanceFactor={14} zIndexRange={[5, 0]} position={[0, radio * 2.6, 0]} style={{ pointerEvents: "none" }}>
          <div className={`etiqueta3d ${nodo.cae ? "caida" : ""}`} style={{ borderColor: colorFinal, color: colorFinal }}>
            {biometrico && nodo.nivel === "dato" ? "⚠ " : ""}
            {esGrupo ? `${abierto ? "−" : "+"} ${nodo.etiqueta} · ${conteo ?? nodo.ramas.length}` : nodo.etiqueta}
          </div>
        </Html>
      )}
    </group>
  );
}
