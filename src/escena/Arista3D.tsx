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
}

/** Número pseudoaleatorio estable a partir del id, para que cada línea tenga su ritmo. */
function semilla(texto: string): number {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (h % 1000) / 1000;
}

export function Arista3D({ arista, desde, hasta, color, resaltada }: Props) {
  const curva = useMemo(() => {
    const [c1, c2] = controlesCurva(desde, hasta);
    return new CubicBezierCurve3(new Vector3(...desde), new Vector3(...c1), new Vector3(...c2), new Vector3(...hasta));
  }, [desde, hasta]);
  const puntos = useMemo(() => curva.getPoints(48), [curva]);

  const probable = arista.certeza === "probable";
  const cantidad = probable ? 2 : 3;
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
        lineWidth={resaltada ? 2.6 : arista.tipo === "tronco" ? 1.8 : 1.1}
        transparent
        opacity={resaltada ? 0.95 : probable ? 0.35 : 0.7}
        dashed={probable}
        dashSize={0.35}
        gapSize={0.2}
        toneMapped={false}
      />
      {Array.from({ length: cantidad }, (_, i) => (
        <mesh key={i} ref={(m) => { paquetes.current[i] = m; }}>
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
