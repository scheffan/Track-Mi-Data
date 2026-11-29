import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { CubicBezierCurve3, Vector3, type Mesh } from "three";
import type { Arista } from "../modelo/arbol";
import { controlesCurva, type Vec3 } from "./disposicion";

interface Props {
  arista: Arista;
  desde: Vec3;
  hasta: Vec3;
  color: string;
  resaltada: boolean;
  atenuada: boolean;
  /** Con muchas líneas en pantalla, los paquetes de luz se muestran solo en lo resaltado (rendimiento). */
  sinPaquetes?: boolean;
  /** Eje del árbol al que pertenece la línea (el seco tiene el suyo). */
  eje?: Vec3;
}

function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Número pseudoaleatorio estable a partir del id, para que cada línea tenga su ritmo. */
function semilla(texto: string): number {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (h % 1000) / 1000;
}

export function Arista3D({ arista, desde, hasta, color, resaltada, atenuada, sinPaquetes, eje }: Props) {
  const curva = useMemo(() => {
    // Rama → hoja es un tallo corto y recto; el resto, curvas que se acercan al eje.
    const [c1, c2]: [Vec3, Vec3] =
      arista.tipo === "hoja"
        ? [lerp(desde, hasta, 0.33), lerp(desde, hasta, 0.66)]
        : controlesCurva(desde, hasta, eje);
    return new CubicBezierCurve3(new Vector3(...desde), new Vector3(...c1), new Vector3(...c2), new Vector3(...hasta));
  }, [desde, hasta, arista.tipo, eje]);
  const puntos = useMemo(() => curva.getPoints(48), [curva]);

  const probable = arista.certeza === "probable";
  const cantidad = arista.tipo === "hoja" ? 1 : probable ? 2 : 3;
  const velocidad = 0.12 + semilla(arista.id) * 0.12;
  const desfase = semilla(arista.id + "x");
  const paquetes = useRef<(Mesh | null)[]>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    paquetes.current.forEach((m, i) => {
      if (!m) return;
      const u = (t * velocidad + desfase + i / cantidad) % 1;
      m.position.copy(curva.getPointAt(u));
      // Los paquetes nacen chicos, crecen a mitad de camino y se apagan al llegar.
      m.scale.setScalar(0.6 + Math.sin(u * Math.PI) * 0.8);
    });
  });

  return (
    <group>
      <Line
        points={puntos}
        color={color}
        lineWidth={resaltada ? 2.6 : arista.tipo === "tronco" ? 3 : arista.tipo === "hoja" ? 0.7 : arista.tipo === "rama" && arista.certeza === null ? 2 : 1.1}
        transparent
        opacity={atenuada ? 0.06 : resaltada ? 0.95 : probable ? 0.35 : 0.7}
        dashed={probable}
        dashSize={0.35}
        gapSize={0.2}
        toneMapped={false}
      />
      {!atenuada && !sinPaquetes && Array.from({ length: cantidad }, (_, i) => (
        <mesh key={i} ref={(m) => { paquetes.current[i] = m; }}>
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
