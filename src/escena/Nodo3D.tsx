import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import type { Group, Mesh } from "three";
import type { Nodo } from "../modelo/arbol";
import { posicionCaida, type Vec3 } from "./disposicion";
import { COLOR_ESTADO } from "./colores";

interface Props {
  nodo: Nodo;
  posicion: Vec3;
  color: string;
  seleccionado: boolean;
  mostrarEtiqueta: boolean;
  onSeleccionar: (id: string) => void;
}

const GRAVEDAD = 6;

export function Nodo3D({ nodo, posicion, color, seleccionado, mostrarEtiqueta, onSeleccionar }: Props) {
  const grupo = useRef<Group>(null);
  const nucleo = useRef<Mesh>(null);
  const [hover, setHover] = useState(false);

  // Si la hoja ya estaba caída al cargar, arranca en el suelo, sin animación.
  const caida = useRef({ aterrizada: nodo.cae, velocidad: 0 });
  const inicial = nodo.cae ? posicionCaida(posicion) : posicion;

  const fijo = nodo.nivel === "nucleo" || nodo.entidad_id === null;
  const radio = fijo ? 0.42 : 0.18 + Math.min(nodo.datos_expuestos.length, 6) * 0.035;

  useFrame((estado, dt) => {
    const g = grupo.current;
    if (!g) return;
    const t = estado.clock.elapsedTime;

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

    // Si la demo se reinicia, la hoja vuelve a su lugar y puede volver a caer.
    caida.current.aterrizada = false;
    caida.current.velocidad = 0;
    g.rotation.x += (0 - g.rotation.x) * Math.min(1, dt * 3);
    g.rotation.z += (0 - g.rotation.z) * Math.min(1, dt * 3);

    // Movimiento suave hacia su lugar y un latido leve.
    g.position.x += (posicion[0] - g.position.x) * Math.min(1, dt * 3);
    g.position.y += (posicion[1] - g.position.y) * Math.min(1, dt * 3);
    g.position.z += (posicion[2] - g.position.z) * Math.min(1, dt * 3);
    const latido = 1 + Math.sin(t * 2 + posicion[0]) * 0.06;
    const escala = (seleccionado || hover ? 1.45 : 1) * latido;
    g.scale.setScalar(escala);
    if (nucleo.current) nucleo.current.rotation.y += dt * 0.6;
  });

  const colorFinal = nodo.cae ? COLOR_ESTADO.resuelto : color;

  return (
    <group
      ref={grupo}
      position={inicial}
      onClick={(e) => {
        e.stopPropagation();
        onSeleccionar(nodo.id);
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
      <mesh ref={nucleo}>
        {fijo ? <octahedronGeometry args={[radio, 0]} /> : <icosahedronGeometry args={[radio, 1]} />}
        <meshBasicMaterial color={colorFinal} toneMapped={false} wireframe={fijo} transparent opacity={nodo.cae ? 0.45 : 1} />
      </mesh>
      {!nodo.cae && (
        <mesh>
          <sphereGeometry args={[radio * 1.9, 16, 16]} />
          <meshBasicMaterial color={colorFinal} transparent opacity={seleccionado ? 0.22 : 0.09} toneMapped={false} depthWrite={false} />
        </mesh>
      )}
      {(mostrarEtiqueta || hover || seleccionado || fijo) && (
        <Html center distanceFactor={14} position={[0, radio * 2.6, 0]} style={{ pointerEvents: "none" }}>
          <div className={`etiqueta3d ${nodo.cae ? "caida" : ""}`} style={{ borderColor: colorFinal, color: colorFinal }}>
            {nodo.etiqueta}
          </div>
        </Html>
      )}
    </group>
  );
}
