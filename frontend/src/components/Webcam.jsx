import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

/** Câmera do navegador. Expõe capture() -> dataURL JPEG (imagem não espelhada). */
const Webcam = forwardRef(function Webcam({ children, guide = false, width = 640 }, ref) {
  const video = useRef(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let stream;
    navigator.mediaDevices?.getUserMedia({ video: { width: { ideal: width }, facingMode: "user" }, audio: false })
      .then((s) => { stream = s; if (video.current) video.current.srcObject = s; })
      .catch(() => setError("Não foi possível acessar a câmera. Verifique a permissão do navegador (é necessário HTTPS ou localhost)."));
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [width]);
  useImperativeHandle(ref, () => ({
    capture(quality = 0.85) {
      const v = video.current;
      if (!v || !v.videoWidth) return null;
      const c = document.createElement("canvas");
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext("2d").drawImage(v, 0, 0);
      return c.toDataURL("image/jpeg", quality);
    },
  }));
  if (error) return <div className="alert error">{error}</div>;
  return (
    <div className="cam">
      <video ref={video} autoPlay playsInline muted />
      {guide && <div className="cam-guide" />}
      <div className="overlay">{children}</div>
    </div>
  );
});
export default Webcam;
