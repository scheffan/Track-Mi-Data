import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Grid, OrbitControls, Stars } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Arbol } from "../modelo/arbol";
import { ID_INTERNET } from "../modelo/arbol";
import { disponer, posicionCaida, type Vec3 } from "./disposicion";
import { colorNodo, COLOR_FONDO, COLOR_INTERNET } from "./colores";
import { Nodo3D } from "./Nodo3D";
import { Arista3D } from "./Arista3D";

interface Props {
  arbol: Arbol;
  seleccion: string | null;
  mostrarEtiquetas: boolean;
  onSeleccionar: (id: string | null) => void;
}

/** Lleva el centro de la cámara hacia el nodo seleccionado (o al centro del árbol). */
function FocoCamara({ objetivo }: { objetivo: Vec3 | null }) {
  const controles = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const destino = useRef(new Vector3());
  useFrame((_, dt) => {
    if (!controles) return;
    destino.current.set(...(objetivo ?? [0, 4.5, 0]));
    controles.target.lerp(destino.current, Math.min(1, dt * 2.5));
    controles.update();
  });
  return null;
}

export function Escena({ arbol, seleccion, mostrarEtiquetas, onSeleccionar }: Props) {
  const posiciones = useMemo(() => disponer(arbol), [arbol]);
  const nodos = useMemo(() => new Map(arbol.nodos.map((n) => [n.id, n])), [arbol]);

  const colorDe = (id: string) => {
    const n = nodos.get(id)!;
    return colorNodo(n.nivel, n.estado, n.id === ID_INTERNET);
  };

  const objetivoCamara = (id: string | null): Vec3 | null => {
    if (!id) return null;
    const p = posiciones.get(id);
    if (!p) return null;
    const destino = nodos.get(id)?.cae ? posicionCaida(p) : p;
    // A mitad de camino entre el nodo y el centro: se acerca sin perder el árbol de vista.
    return [destino[0] * 0.5, (destino[1] + 4.5) * 0.5, destino[2] * 0.5];
  };

  // Las líneas hacia hojas caídas ya no se dibujan: el dato dejó de estar ahí.
  const aristas = arbol.aristas.filter((a) => !nodos.get(a.desde)?.cae && !nodos.get(a.hasta)?.cae);

  return (
    <Canvas camera={{ position: [19, 5, 19], fov: 55 }} dpr={[1, 2]} onPointerMissed={() => onSeleccionar(null)}>
      <color attach="background" args={[COLOR_FONDO]} />
      <fog attach="fog" args={[COLOR_FONDO, 18, 48]} />
      <Stars radius={80} depth={40} count={2500} factor={3} fade speed={0.6} />
      <Grid
        position={[0, 0, 0]}
        args={[60, 60]}
        cellSize={0.8}
        cellThickness={0.5}
        cellColor="#0b3d4a"
        sectionSize={4}
        sectionThickness={1}
        sectionColor={COLOR_INTERNET}
        fadeDistance={38}
        fadeStrength={1.5}
        infiniteGrid
      />

      {aristas.map((a) => (
        <Arista3D
          key={a.id}
          arista={a}
          desde={posiciones.get(a.desde)!}
          hasta={posiciones.get(a.hasta)!}
          color={colorDe(a.hasta)}
          resaltada={seleccion !== null && (a.desde === seleccion || a.hasta === seleccion)}
        />
      ))}

      {arbol.nodos.map((n) => (
        <Nodo3D
          key={n.id}
          nodo={n}
          posicion={posiciones.get(n.id)!}
          color={colorDe(n.id)}
          seleccionado={n.id === seleccion}
          mostrarEtiqueta={mostrarEtiquetas}
          onSeleccionar={onSeleccionar}
        />
      ))}

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={4}
        maxDistance={40}
        maxPolarAngle={Math.PI * 0.62}
        autoRotate={seleccion === null}
        autoRotateSpeed={0.35}
      />
      <FocoCamara objetivo={objetivoCamara(seleccion)} />

      <EffectComposer>
        <Bloom intensity={1.3} luminanceThreshold={0.12} luminanceSmoothing={0.3} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}
