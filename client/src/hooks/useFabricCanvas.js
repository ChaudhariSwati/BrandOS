import { useEffect, useRef, useState } from 'react';
import { fabric } from 'fabric';

export default function useFabricCanvas() {
  const canvasElementRef = useRef(null);
  const [canvas, setCanvas] = useState(null);

  useEffect(() => {
    let mounted = true;
    let ro = null;
    const createdCanvasRef = { current: null };

    const createIfVisible = () => {
      const el = canvasElementRef.current;
      if (!el || !mounted) return false;
      const width = el.clientWidth || el.width || 0;
      const height = el.clientHeight || el.height || 0;
      if (width === 0 && height === 0) return false;

      // Avoid creating multiple canvases
      if (createdCanvasRef.current) return true;

      const fabricCanvas = new fabric.Canvas(el, {
        preserveObjectStacking: true,
        selection: true,
        renderOnAddRemove: true,
      });
      if (fabricCanvas.calcOffset) fabricCanvas.calcOffset();
      fabricCanvas.renderAll();
      createdCanvasRef.current = fabricCanvas;
      setCanvas((current) => current || fabricCanvas);

      return true;
    };

    if (!createIfVisible()) {
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => {
          if (createIfVisible() && ro) {
            ro.disconnect();
            ro = null;
          }
        });
        if (canvasElementRef.current) ro.observe(canvasElementRef.current);
      } else {
        const pollInterval = setInterval(() => {
          if (createIfVisible()) clearInterval(pollInterval);
        }, 100);
      }
    }

    return () => {
      mounted = false;
      if (ro) ro.disconnect();
      if (createdCanvasRef.current) {
        try {
          createdCanvasRef.current.dispose();
        } catch (e) {
          // ignore
        }
        createdCanvasRef.current = null;
      }
      setCanvas(null);
    };
  }, []);

  return {
    canvasRef: canvasElementRef,
    canvas,
  };
}