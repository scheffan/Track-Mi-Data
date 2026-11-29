import { useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, Stars } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { relacionados, type Arbol, type Nodo } from "../modelo/arbol";
import { BASE_SECO, disponer, posicionCaida, type Vec3 } from "./disposicion";
import { COLOR_BORRADO, COLOR_ESTADO, COLOR_FAMILIA, COLOR_FONDO, COLOR_HOJA_SECA, COLOR_INTERNET, COLOR_NUCLEO, COLOR_PODADA } from "./colores";
import { Nodo3D } from "./Nodo3D";
import { Arista3D } from "./Arista3D";
import { Camara, type PedidoCamara } from "./Camara";

interface Props {
  arbol: Arbol;
  seleccion: string | null;
  mostrarEtiquetas: boolean;
  onSeleccionar: (id: string | null, agregar?: boolean) => void;
  /** Empresas en la lista de poda. */
  bolsa: Set<string>;
  /** Pedidos de cámara que llegan de la interfaz (vistas rápidas, subir y bajar). */
  pedidoCamara: PedidoCamara | null;
  /** Ramas gruesas abiertas y cuántas empresas muestra cada una. */
  abiertos: Set<string>;
  conteo: Map<string, number>;
}

/** Qué tan cerca se acerca la cámara al elegir cada tipo de nodo. */
const DISTANCIA_FOCO = { dato: 6, nucleo: 9, tronco: 12, grupo: 14, rama: 5.5, hoja: 3.5 } as const;

/** Raíces y hojas: color de su familia de datos. Ramas: estado del pedido. */
function colorDe(n: Nodo): string {
  if (n.nivel === "nucleo") return COLOR_NUCLEO;
  if (n.podada) {
    if (n.nivel === "rama") return COLOR_BORRADO[n.borrado.tipo];
    if (n.nivel === "hoja") return COLOR_HOJA_SECA;
    return COLOR_PODADA;
  }
  if (n.nivel === "tronco" || n.nivel === "grupo") return COLOR_INTERNET;
  if (n.nivel === "rama") return COLOR_ESTADO[n.estado];
  return COLOR_FAMILIA[n.familia!];
}

export function Escena({ arbol, seleccion, mostrarEtiquetas, onSeleccionar, pedidoCamara, abiertos, conteo, bolsa }: Props) {
  const posiciones = useMemo(() => disponer(arbol), [arbol]);
  const nodos = useMemo(() => new Map(arbol.nodos.map((n) => [n.id, n])), [arbol]);
  const foco = useMemo(() => relacionados(arbol, seleccion), [arbol, seleccion]);

  const [pedido, setPedido] = useState<PedidoCamara | null>(null);
  const [girando, setGirando] = useState(true);

  // Los pedidos de la interfaz pasan directo a la cámara.
  useEffect(() => {
    if (pedidoCamara) {
      setGirando(false);
      setPedido(pedidoCamara);
    }
  }, [pedidoCamara]);

  // Al elegir un nodo, la cámara se acerca a él (y deja de girar sola).
  // También si el nodo elegido cambia de lugar (ej. te desuscribís y su rama cae al montón de podadas).
  const lugarElegido = seleccion ? posiciones.get(seleccion)?.join(",") : undefined;
  useEffect(() => {
    if (!seleccion) return;
    const n = nodos.get(seleccion);
    const p = posiciones.get(seleccion);
    if (!n || !p) return;
    const objetivo: Vec3 = n.cae ? posicionCaida(p) : p;
    setGirando(false);
    setPedido({ n: Date.now(), tipo: "ir", objetivo, distancia: DISTANCIA_FOCO[n.nivel] });
    // Solo cuando cambia la selección o su lugar, no cuando cambia el resto del árbol.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccion, lugarElegido]);

  // Las líneas hacia lo que ya se borró no se dibujan: el dato dejó de estar ahí.
  const aristas = arbol.aristas.filter((a) => !nodos.get(a.desde)?.cae && !nodos.get(a.hasta)?.cae);

  // Las raíces viajan con su color; las ramas, con el color de su estado.
  const colorArista = (desde: Nodo, hasta: Nodo) =>
    hasta.podada ? COLOR_PODADA : desde.nivel === "dato" ? colorDe(desde) : hasta.nivel === "rama" || hasta.nivel === "hoja" ? colorDe(hasta) : COLOR_INTERNET;

  return (
    <Canvas camera={{ position: [19, 6, 19], fov: 55 }} dpr={[1, 2]} onPointerMissed={(e) => { if (!e.ctrlKey && !e.metaKey) onSeleccionar(null); }}>
      <color attach="background" args={[COLOR_FONDO]} />
      <fog attach="fog" args={[COLOR_FONDO, 20, 52]} />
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
        fadeDistance={40}
        fadeStrength={1.5}
        infiniteGrid
      />

      {aristas.map((a) => {
        const desde = nodos.get(a.desde)!;
        const hasta = nodos.get(a.hasta)!;
        const enFoco = foco !== null && foco.has(a.desde) && foco.has(a.hasta);
        return (
          <Arista3D
            key={a.id}
            arista={a}
            desde={posiciones.get(a.desde)!}
            hasta={posiciones.get(a.hasta)!}
            color={colorArista(desde, hasta)}
            resaltada={enFoco}
            atenuada={foco !== null && !enFoco}
            sinPaquetes={(aristas.length > 150 && !enFoco) || hasta.podada}
            eje={hasta.podada ? BASE_SECO : undefined}
          />
        );
      })}

      {arbol.nodos.map((n) => (
        <Nodo3D
          key={n.id}
          nodo={n}
          posicion={posiciones.get(n.id)!}
          color={colorDe(n)}
          seleccionado={n.id === seleccion}
          atenuado={foco !== null && !foco.has(n.id)}
          mostrarEtiqueta={mostrarEtiquetas && n.nivel !== "hoja"}
          onSeleccionar={onSeleccionar}
          abierto={abiertos.has(n.id)}
          conteo={conteo.get(n.id)}
          enBolsa={bolsa.has(n.id)}
        />
      ))}

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={1.5}
        maxDistance={45}
        maxPolarAngle={Math.PI * 0.95}
        zoomToCursor
        screenSpacePanning
        autoRotate={girando}
        autoRotateSpeed={0.35}
        onStart={() => setGirando(false)}
      />
      <Camara pedido={pedido} />

      <EffectComposer>
        <Bloom intensity={1.3} luminanceThreshold={0.12} luminanceSmoothing={0.3} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}
