import { Camera, Trash2, Upload } from "lucide-react";
import { useRef } from "react";
import Webcam from "./Webcam";

/** Captura de 1 a 5 fotos do rosto (webcam ou upload) para o cadastro facial. */
export default function PhotoCapture({ fotos, setFotos }) {
  const cam = useRef(null);
  const snap = () => { const f = cam.current?.capture(); if (f && fotos.length < 5) setFotos([...fotos, f]); };
  const upload = (e) => {
    [...e.target.files].slice(0, 5 - fotos.length).forEach((file) => {
      const r = new FileReader();
      r.onload = () => setFotos((prev) => [...prev, r.result]);
      r.readAsDataURL(file);
    });
    e.target.value = "";
  };
  return (
    <div className="stack" style={{ gap: 10 }}>
      <Webcam ref={cam} guide />
      <div className="row">
        <button type="button" className="btn" onClick={snap} disabled={fotos.length >= 5}><Camera size={16} /> Tirar foto</button>
        <label className="btn outline"><Upload size={16} /> Enviar arquivo
          <input type="file" accept="image/*" multiple hidden onChange={upload} /></label>
        <span className="muted small">{fotos.length}/5 fotos — tire 2 ou 3 com ângulos levemente diferentes.</span>
      </div>
      <div className="thumbs">
        {fotos.map((f, i) => (
          <div key={i} style={{ position: "relative" }}>
            <img src={f} alt={`foto ${i + 1}`} />
            <button type="button" className="btn danger xs" style={{ position: "absolute", top: 2, right: 2 }}
              onClick={() => setFotos(fotos.filter((_, j) => j !== i))}><Trash2 size={12} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
