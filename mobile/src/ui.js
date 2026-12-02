import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "./api";
import { C } from "./theme";

export function useFetch(path, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    setLoading(true);
    try { setData(await api(path)); setError(null); } catch (e) { setError(e.message); }
    setLoading(false);
  }, [path]);
  useEffect(() => { reload(); }, [reload, ...deps]); // eslint-disable-line
  return { data, error, loading, reload, setData };
}

export const Card = ({ children, style, onPress }) =>
  onPress ? <Pressable onPress={onPress} style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }, style]}>{children}</Pressable>
    : <View style={[s.card, style]}>{children}</View>;

export const Title = ({ children, style }) => <Text style={[s.title, style]}>{children}</Text>;
export const Muted = ({ children, style }) => <Text style={[s.muted, style]}>{children}</Text>;
export const Loading = () => <ActivityIndicator style={{ margin: 30 }} color={C.blue} />;
export const ErrorText = ({ error }) => (error ? <Text style={s.error}>{error}</Text> : null);

export function Button({ title, onPress, icon, variant = "solid", disabled, style }) {
  const outline = variant === "outline";
  const bg = variant === "danger" ? C.red : outline ? "#fff" : C.blue;
  return (
    <Pressable disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, borderColor: variant === "danger" ? C.red : C.blue, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, style]}>
      {icon && <Ionicons name={icon} size={18} color={outline ? C.blue : "#fff"} />}
      <Text style={{ color: outline ? C.blue : "#fff", fontWeight: "600" }}>{title}</Text>
    </Pressable>
  );
}

const BADGE = { blue: [C.blueSoft, C.blue], green: [C.greenSoft, C.green], red: [C.redSoft, C.red], orange: [C.orangeSoft, C.orange], gray: ["#f0f1f5", C.muted] };
export function Badge({ color = "blue", children }) {
  const [bg, fg] = BADGE[color];
  return <View style={[s.badge, { backgroundColor: bg }]}><Text style={{ color: fg, fontSize: 12, fontWeight: "600" }}>{children}</Text></View>;
}
export const RiskBadge = ({ nivel, rotulo, prob }) =>
  <Badge color={{ bem: "green", atencao: "orange", risco: "red" }[nivel] || "gray"}>{rotulo}{prob != null ? ` · ${Math.round(prob * 100)}%` : ""}</Badge>;

export function Segmented({ options, value, onChange }) {
  return (
    <View style={s.seg}>
      {options.map(([k, l]) => (
        <Pressable key={k} onPress={() => onChange(k)} style={[s.segItem, value === k && s.segOn]}>
          <Text style={{ color: value === k ? C.blue : C.muted, fontWeight: value === k ? "700" : "500", fontSize: 13 }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 14, gap: 12 },
  card: { backgroundColor: C.card, borderRadius: 8, borderWidth: 1, borderColor: C.border, padding: 16 },
  title: { fontSize: 18, fontWeight: "600", color: C.text, marginBottom: 6 },
  muted: { color: C.muted, fontSize: 13 },
  error: { color: "#b42318", backgroundColor: C.redSoft, padding: 10, borderRadius: 6 },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 6, borderWidth: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, alignSelf: "flex-start" },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: 6, padding: 11, fontSize: 15, color: C.text },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  seg: { flexDirection: "row", backgroundColor: "#fff", borderRadius: 8, borderWidth: 1, borderColor: C.border, padding: 3 },
  segItem: { flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: 6 },
  segOn: { backgroundColor: C.blueSoft },
  big: { fontSize: 30, color: C.blue },
});
