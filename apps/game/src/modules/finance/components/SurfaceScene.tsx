import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Surface } from "@shared/finance/surface";
import SurfaceMesh, { surfaceGeometry } from "./SurfaceMesh";

/**
 * A cena usa apenas `three` e `@react-three/fiber`.
 *
 * O `drei` traria `OrbitControls`, `Line` e `Text` prontos, mas arrasta dezenas
 * de dependências opcionais que o pré-empacotamento do Vite não resolve — o que
 * aqui se traduzia em «504 Outdated Optimize Dep» a cada arranque e numa cena
 * que nunca carregava. As três peças que faltavam custam vinte linhas, e os
 * rótulos em HTML ficam mais nítidos do que texto desenhado em WebGL.
 */

const BOARD = 10;

/** O plano z = 0: a fronteira entre o plano que fecha e o que fura. */
function ViabilityPlane() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[BOARD * 1.08, BOARD * 1.08]} />
      <meshBasicMaterial
        color="#ffd400"
        transparent
        opacity={0.07}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

/**
 * A linha onde a superfície corta o plano zero: para cada aluguel, o menor
 * empréstimo que faz a conta fechar.
 *
 * Desenhada como tubo e não como `LineSegments` porque o WebGL ignora a
 * espessura de linha na maioria das plataformas — um fio de um pixel
 * desaparecia contra a grelha.
 */
function BreakEvenLine({ surface }: { surface: Surface }) {
  const geometry = useMemo(() => {
    const { toX, toZ } = surfaceGeometry(surface);
    const points = surface.breakEven.flatMap((entry, index) => {
      if (entry.loan === null) return [];
      const column = surface.loans.values.indexOf(entry.loan);
      if (column < 0) return [];
      // Ligeiramente acima do plano, senão desaparece dentro dele.
      return [new THREE.Vector3(toX(index), 0.03, toZ(column))];
    });

    if (points.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.1);
    return new THREE.TubeGeometry(curve, points.length * 6, 0.045, 8, false);
  }, [surface]);

  if (!geometry) return null;

  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color="#2f7d5d" />
    </mesh>
  );
}

/** Órbita à volta do centro, sem deixar descer abaixo do plano. */
function Orbit() {
  const { camera, gl } = useThree();
  const controls = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const instance = new OrbitControls(camera, gl.domElement);
    instance.enablePan = false;
    instance.enableDamping = true;
    instance.dampingFactor = 0.08;
    instance.minDistance = 9;
    instance.maxDistance = 26;
    // Visto por baixo, uma superfície mente: esconde os vales atrás das cristas.
    instance.maxPolarAngle = Math.PI / 2.15;
    instance.minPolarAngle = 0.2;
    controls.current = instance;
    return () => instance.dispose();
  }, [camera, gl]);

  useFrame(() => controls.current?.update());
  return null;
}

export default function SurfaceScene({ surface }: { surface: Surface }) {
  return (
    <div className="relative h-full w-full">
      <Canvas
        camera={{ position: [11, 8, 12], fov: 42 }}
        /* O fundo é o da aplicação: isto é um objeto na página, não um jogo. */
        style={{ background: "#070711" }}
        dpr={[1, 2]}
      >
        <ambientLight intensity={0.75} />
        <directionalLight position={[8, 12, 6]} intensity={1.15} />
        <directionalLight position={[-8, 5, -6]} intensity={0.35} />

        <ViabilityPlane />
        <SurfaceMesh surface={surface} />
        <BreakEvenLine surface={surface} />

        {/* Referência de escala no plano zero, sem competir com a malha. */}
        <gridHelper
          args={[BOARD * 1.08, 12, "rgba(255,212,0,0.45)", "rgba(255,212,0,0.16)"]}
          position={[0, 0.001, 0]}
        />

        <Orbit />
      </Canvas>

      {/* Legenda em HTML: mais nítida e sem fonte a carregar dentro da cena. */}
      <div className="pointer-events-none absolute left-4 top-4 space-y-1.5 text-xs">
        <p className="font-medium text-[#f8fafc]">
          Aluguel {surface.rents.min}–{surface.rents.max} €
          <span className="mx-1.5 text-muted">×</span>
          empréstimo 0–{surface.loans.max / 1000}k €
        </p>
        <p className="flex items-center gap-1.5 text-muted">
          <span
            className="inline-block h-0.5 w-5 rounded"
            style={{ background: "var(--positive)" }}
          />
          menor empréstimo que fecha a conta
        </p>
        <p className="flex items-center gap-1.5 text-muted">
          <span
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ background: "var(--negative)" }}
          />
          abaixo do plano: o saldo fura
        </p>
      </div>
    </div>
  );
}
