import { CameraView, useCameraPermissions } from "expo-camera";
import { useEffect, useRef, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { api } from "../api";
import { Button, Card, ErrorText, Loading, Muted, s } from "../ui";
import { C, fmtDate } from "../theme";

const COR = { verde: C.green, laranja: C.orange, vermelho: C.red };
const BG = { verde: C.greenSoft, laranja: C.orangeSoft, vermelho: C.redSoft };

/** Chamada automática pelo celular: tira fotos periódicas e envia ao servidor (face_recognition). */
export default function ChamadaScreen({ route }) {
  const { compId } = route.params;
  const [perm, requestPerm] = useCameraPermissions();
  const [chamada, setChamada] = useState(null);
  const [faces, setFaces] = useState([]);
  const [feed, setFeed] = useState([]);
  const [count, setCount] = useState(null);
  const [err, setErr] = useState(null);
  const [facing, setFacing] = useState("back");
  const [final, setFinal] = useState(null);
  const cam = useRef(null);
  const ativo = useRef(false);
  const visto = useRef({});

  useEffect(() => () => { ativo.current = false; }, []);

  const iniciar = async () => {
    setErr(null);
    try { const ch = await api(`competencias/${compId}/chamadas`, { method: "POST", body: {} }); setChamada(ch); loop(ch.id); }
    catch (e) { setErr(e.message); }
  };
  const loop = async (chid) => {
    ativo.current = true;
    while (ativo.current) {
      try {
        const foto = await cam.current?.takePictureAsync({ base64: true, quality: 0.35, shutterSound: false });
        if (foto && ativo.current) {
          const r = await api(`chamadas/${chid}/frame`, { method: "POST", body: { image: `data:image/jpeg;base64,${foto.base64}` } });
          setFaces(r.faces); setCount(r); setErr(null);
          const novos = r.faces.filter((f) => {
            const k = `${f.aluno?.id || "x"}-${f.status}`;
            if (Date.now() - (visto.current[k] || 0) < 6000) return false;
            visto.current[k] = Date.now(); return true;
          }).map((f) => ({ ...f, key: `${Date.now()}-${Math.random()}`, hora: new Date().toLocaleTimeString("pt-BR") }));
          if (novos.length) setFeed((p) => [...novos, ...p].slice(0, 40));
        }
      } catch (e) { setErr(e.message); }
      await new Promise((r) => setTimeout(r, 700));
    }
  };
  const finalizar = async () => {
    ativo.current = false;
    try { setFinal(await api(`chamadas/${chamada.id}/finalizar`, { method: "POST", body: {} })); } catch (e) { setErr(e.message); }
  };

  if (!perm) return <Loading />;
  if (!perm.granted) return <View style={s.content}><Button title="Permitir câmera" icon="camera" onPress={requestPerm} /></View>;
  if (final) {
    return (
      <FlatList style={s.screen} contentContainerStyle={s.content} data={final.alunos} keyExtractor={(a) => a.id}
        ListHeaderComponent={<Card><Text style={{ fontWeight: "700" }}>Chamada de {fmtDate(final.data)} finalizada</Text>
          <Muted>{final.total_presentes} de {final.total_alunos} presentes. Ajustes manuais podem ser feitos na versão web.</Muted></Card>}
        renderItem={({ item }) => <View style={s.between}><Text>{item.nome}</Text><Text style={{ color: item.presente ? C.green : C.red }}>{item.presente ? "Presente" : "Ausente"}</Text></View>} />
    );
  }
  const mirror = facing === "front";
  return (
    <View style={[s.screen, { padding: 12, gap: 10 }]}>
      <View style={{ aspectRatio: 3 / 4, borderRadius: 10, overflow: "hidden", backgroundColor: "#000" }}>
        <CameraView ref={cam} style={{ flex: 1 }} facing={facing} animateShutter={false} />
        {faces.map((f, i) => {
          const left = mirror ? 1 - f.box.right : f.box.left;
          return (
            <View key={i} pointerEvents="none" style={{ position: "absolute", borderWidth: 3, borderRadius: 6, borderColor: COR[f.status],
              left: `${left * 100}%`, top: `${f.box.top * 100}%`, width: `${(f.box.right - f.box.left) * 100}%`, height: `${(f.box.bottom - f.box.top) * 100}%` }}>
              <Text style={{ position: "absolute", bottom: -22, color: "#fff", backgroundColor: COR[f.status], fontSize: 11, paddingHorizontal: 4 }}>{f.aluno?.nome || "Não identificado"}</Text>
            </View>
          );
        })}
      </View>
      <ErrorText error={err} />
      {!chamada ? (
        <View style={s.row}>
          <Button style={{ flex: 1 }} title="Iniciar chamada de hoje" icon="play" onPress={iniciar} />
          <Button variant="outline" title="" icon="camera-reverse" onPress={() => setFacing(facing === "back" ? "front" : "back")} />
        </View>
      ) : (
        <View style={s.between}>
          <Text style={{ fontSize: 22, color: C.blue }}>{count?.total_presentes ?? chamada.total_presentes} / {chamada.total_alunos} presentes</Text>
          <Button variant="danger" title="Finalizar" icon="stop-circle" onPress={finalizar} />
        </View>
      )}
      <FlatList data={feed} keyExtractor={(f) => f.key} style={{ flex: 1 }}
        renderItem={({ item }) => (
          <View style={{ backgroundColor: BG[item.status], borderLeftWidth: 4, borderLeftColor: COR[item.status], padding: 8, borderRadius: 6, marginBottom: 6 }}>
            <Muted>{item.hora}</Muted><Text>{item.mensagem}</Text>
          </View>
        )} />
    </View>
  );
}
