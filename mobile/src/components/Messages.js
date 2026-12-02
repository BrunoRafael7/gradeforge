import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { api } from "../api";
import { useAuth } from "../auth";
import { Badge, Button, Card, ErrorText, Loading, Muted, s, useFetch } from "../ui";
import { C } from "../theme";

/** Timeline: professor publica, alunos respondem; respostas ficam recolhidas atrás de um botão com a contagem. */
export default function Messages({ compId }) {
  const { user } = useAuth();
  const { data, error, loading, setData } = useFetch(`competencias/${compId}/mensagens`);
  const [texto, setTexto] = useState("");
  const [abertos, setAbertos] = useState({});
  const [resp, setResp] = useState({});
  const [err, setErr] = useState(null);
  const staff = user.role !== "aluno";
  const post = async (body) => {
    try { setErr(null); setData(await api(`competencias/${compId}/mensagens`, { method: "POST", body })); return true; }
    catch (e) { setErr(e.message); return false; }
  };
  if (loading && !data) return <Loading />;
  return (
    <View style={{ gap: 12 }}>
      <ErrorText error={error || err} />
      {staff && (
        <Card style={{ gap: 8 }}>
          <TextInput style={[s.input, { minHeight: 70 }]} multiline placeholder="Mensagem para toda a turma..." value={texto} onChangeText={setTexto} />
          <Button title="Publicar" icon="send" disabled={!texto.trim()} onPress={async () => (await post({ texto })) && setTexto("")} />
        </Card>
      )}
      {!data?.length && <Muted style={{ textAlign: "center" }}>Nenhuma mensagem.</Muted>}
      {data?.map((m) => (
        <Card key={m.id} style={{ gap: 8 }}>
          <View style={s.row}><Text style={{ fontWeight: "700" }}>{m.autor.nome}</Text><Badge>{m.autor.role === "aluno" ? "Aluno" : "Professor"}</Badge></View>
          <Muted>{new Date(m.criado_em).toLocaleString("pt-BR")}</Muted>
          <Text style={{ lineHeight: 20 }}>{m.texto}</Text>
          <Pressable onPress={() => setAbertos({ ...abertos, [m.id]: !abertos[m.id] })}>
            <Text style={{ color: C.blue, fontWeight: "600" }}>{abertos[m.id] ? "Ocultar" : "Ver"} {m.respostas.length} {m.respostas.length === 1 ? "resposta" : "respostas"} · Responder</Text>
          </Pressable>
          {abertos[m.id] && (
            <View style={{ borderLeftWidth: 3, borderLeftColor: C.blueSoft, paddingLeft: 10, gap: 8 }}>
              {m.respostas.map((r) => (
                <View key={r.id}><Text style={{ fontWeight: "600" }}>{r.autor.nome}</Text><Text>{r.texto}</Text></View>
              ))}
              <View style={s.row}>
                <TextInput style={[s.input, { flex: 1 }]} placeholder="Sua resposta..." value={resp[m.id] || ""} onChangeText={(t) => setResp({ ...resp, [m.id]: t })} />
                <Button title="Enviar" disabled={!resp[m.id]?.trim()} onPress={async () => (await post({ texto: resp[m.id], parent_id: m.id })) && setResp({ ...resp, [m.id]: "" })} />
              </View>
            </View>
          )}
        </Card>
      ))}
    </View>
  );
}
