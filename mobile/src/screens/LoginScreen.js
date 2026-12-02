import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from "react-native";
import { useAuth } from "../auth";
import { api, API_URL, saveSession } from "../api";
import { Button, ErrorText, Muted, s } from "../ui";
import { C } from "../theme";

/** No smartphone, aluno e professor entram APENAS com reconhecimento facial. */
export default function LoginScreen() {
  const { setUser } = useAuth();
  const [perm, requestPerm] = useCameraPermissions();
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const cam = useRef(null);

  const entrar = async () => {
    setBusy(true); setError(null);
    try {
      const foto = await cam.current.takePictureAsync({ base64: true, quality: 0.5, skipProcessing: false });
      const r = await api("auth/mobile", { method: "POST", body: { username: username.trim(), image: `data:image/jpeg;base64,${foto.base64}` } });
      await saveSession(r);
      setUser(r.user);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ backgroundColor: C.blue, paddingTop: 60, paddingBottom: 24, paddingHorizontal: 20 }}>
        <View style={s.row}><Ionicons name="scan" size={32} color="#fff" /><Text style={{ color: "#fff", fontSize: 28, fontWeight: "800" }}>EduVision</Text></View>
        <Text style={{ color: "#fff", opacity: 0.9, marginTop: 6 }}>Entrada por reconhecimento facial</Text>
      </View>
      <View style={{ padding: 16, gap: 12, flex: 1 }}>
        <TextInput style={s.input} placeholder="Matrícula ou usuário" autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setUsername} />
        {!perm?.granted ? (
          <Button title="Permitir uso da câmera" icon="camera" onPress={requestPerm} />
        ) : (
          <View style={{ flex: 1, borderRadius: 12, overflow: "hidden", maxHeight: 420 }}>
            <CameraView ref={cam} style={{ flex: 1 }} facing="front" />
            <View pointerEvents="none" style={{ position: "absolute", top: "12%", left: "18%", right: "18%", bottom: "12%", borderWidth: 2, borderColor: "rgba(255,255,255,.8)", borderStyle: "dashed", borderRadius: 200 }} />
          </View>
        )}
        <ErrorText error={error} />
        <Button title={busy ? "Reconhecendo..." : "Entrar com reconhecimento facial"} icon="scan" onPress={entrar} disabled={busy || !username.trim() || !perm?.granted} />
        <Muted style={{ textAlign: "center" }}>O rosto precisa estar cadastrado (feito pela secretaria ou no 1º acesso pela web).{"\n"}Servidor: {API_URL}</Muted>
      </View>
    </KeyboardAvoidingView>
  );
}
