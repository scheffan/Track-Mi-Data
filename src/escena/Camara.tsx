/**
 * Control de cámara: animaciones suaves hacia un punto (selección, vistas rápidas,
 * subir y bajar). Fuera de esas animaciones, la cámara queda libre para el usuario:
 * girar, hacer zoom hacia el cursor y desplazarse.
 */
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Vec3 } from "./disposicion";

export type PedidoCamara =
  | { n: number; tipo: "ir"; objetivo: Vec3; distancia: number; altura?: number }
  | { n: number; tipo: "mover"; dy: number };

interface Animacion {
  t: number;
  desdeObjetivo: Vector3;
  hastaObjetivo: Vector3;
  desdeCamara: Vector3;
  hastaCamara: Vector3;
}

const DURACION = 0.9;
const suave = (x: number) => 1 - Math.pow(1 - x, 3);

export function Camara({ pedido }: { pedido: PedidoCamara | null }) {
  const controles = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const camara = useThree((s) => s.camera);
  const anim = useRef<Animacion | null>(null);

  useEffect(() => {
    if (!pedido || !controles) return;
    const objetivoActual = controles.target.clone();
    const camaraActual = camara.position.clone();
    let hastaObjetivo: Vector3;
    let hastaCamara: Vector3;

    if (pedido.tipo === "mover") {
      const d = new Vector3(0, pedido.dy, 0);
      hastaObjetivo = objetivoActual.clone().add(d);
      hastaCamara = camaraActual.clone().add(d);
    } else {
      hastaObjetivo = new Vector3(...pedido.objetivo);
      // Mantiene el ángulo horizontal desde el que estás mirando y ajusta la distancia.
      const dir = camaraActual.clone().sub(objetivoActual);
      dir.y = 0;
      if (dir.lengthSq() < 1e-6) dir.set(1, 0, 1);
      dir.normalize().multiplyScalar(pedido.distancia);
      dir.y = pedido.altura ?? pedido.distancia * 0.35;
      hastaCamara = hastaObjetivo.clone().add(dir);
    }

    anim.current = { t: 0, desdeObjetivo: objetivoActual, hastaObjetivo, desdeCamara: camaraActual, hastaCamara };
  }, [pedido, controles, camara]);

  useFrame((_, dt) => {
    const a = anim.current;
    if (!a || !controles) return;
    a.t = Math.min(1, a.t + dt / DURACION);
    const k = suave(a.t);
    controles.target.lerpVectors(a.desdeObjetivo, a.hastaObjetivo, k);
    camara.position.lerpVectors(a.desdeCamara, a.hastaCamara, k);
    controles.update();
    if (a.t >= 1) anim.current = null;
  });

  return null;
}
