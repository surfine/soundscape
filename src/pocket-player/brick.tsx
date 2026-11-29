import { useEffect, useRef, useState } from "preact/hooks";
import { type Lang, t } from "./i18n.ts";

interface BrickProps {
  lang: Lang;
  paddleDeltaRef: { current: number };
  launchSignal: number;
  onExit: () => void;
}

const W = 200;
const H = 128;
const ROWS = 4;
const COLS = 8;

export function BrickGame({ lang, paddleDeltaRef, launchSignal, onExit }: BrickProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [launched, setLaunched] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const launchedRef = useRef(false);
  const gameOverRef = useRef(false);

  useEffect(() => {
    if (launchSignal > 0 && !gameOverRef.current && !launchedRef.current) {
      launchedRef.current = true;
      setLaunched(true);
    } else if (launchSignal > 0 && gameOverRef.current) {
      onExit();
    }
  }, [launchSignal, onExit]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let paddleX = (W - 36) / 2;
    let ballX = W / 2;
    let ballY = H - 18;
    let vx = 1.65;
    let vy = -1.75;
    let curScore = 0;
    let curLives = 3;
    const bricks = Array.from({ length: ROWS * COLS }, () => true);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") paddleX = Math.max(2, paddleX - 10);
      else if (e.key === "ArrowRight") paddleX = Math.min(W - 38, paddleX + 10);
    };
    window.addEventListener("keydown", onKey);

    let raf = 0;
    const tick = () => {
      if (paddleDeltaRef.current !== 0) {
        paddleX = Math.max(2, Math.min(W - 38, paddleX + paddleDeltaRef.current * 9));
        paddleDeltaRef.current = 0;
      }

      if (launchedRef.current && !gameOverRef.current) {
        ballX += vx;
        ballY += vy;
        if (ballX <= 3 || ballX >= W - 3) vx = -vx;
        if (ballY <= 14) vy = -vy;

        // Paddle hit
        if (ballY >= H - 14 && ballY <= H - 9 && ballX >= paddleX - 2 && ballX <= paddleX + 38) {
          vy = -Math.abs(vy);
          const offset = (ballX - (paddleX + 18)) / 18;
          vx = offset * 2.2 || vx;
        }

        // Brick hit
        const bw = Math.floor((W - 16) / COLS);
        const bh = 8;
        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const idx = r * COLS + c;
            if (!bricks[idx]) continue;
            const bx = 8 + c * bw;
            const by = 20 + r * (bh + 2);
            if (ballX >= bx && ballX <= bx + bw - 2 && ballY >= by && ballY <= by + bh) {
              bricks[idx] = false;
              vy = -vy;
              curScore += 10;
              setScore(curScore);
              if (bricks.every((b) => !b)) {
                bricks.fill(true);
              }
              break;
            }
          }
        }

        if (ballY > H) {
          curLives -= 1;
          setLives(curLives);
          launchedRef.current = false;
          setLaunched(false);
          ballX = paddleX + 18;
          ballY = H - 18;
          if (curLives <= 0) {
            gameOverRef.current = true;
            setGameOver(true);
          }
        }
      } else if (!launchedRef.current) {
        ballX = paddleX + 18;
        ballY = H - 18;
      }

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#1a2433";
      // Bricks
      const bw = Math.floor((W - 16) / COLS);
      for (let r = 0; r < ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          if (!bricks[r * COLS + c]) continue;
          ctx.fillRect(8 + c * bw, 20 + r * 10, bw - 2, 7);
        }
      }
      // Paddle & ball
      ctx.fillRect(Math.round(paddleX), H - 12, 36, 4);
      ctx.fillRect(Math.round(ballX - 2), Math.round(ballY - 2), 4, 4);

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [paddleDeltaRef]);

  return (
    <div class="ipod-brick">
      <div class="ipod-brick-hud">
        <span>{score}</span>
        <span>{"♥".repeat(Math.max(0, lives))}</span>
      </div>
      <canvas ref={canvasRef} width={W} height={H} class="ipod-brick-canvas" />
      {!launched && !gameOver && <div class="ipod-brick-overlay">{t("game_launch", lang)}</div>}
      {gameOver && <div class="ipod-brick-overlay">{t("game_over", lang)}</div>}
    </div>
  );
}
