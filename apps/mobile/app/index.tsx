import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { orpc } from "@/lib/rpc";

export default function Home() {
  const [name, setName] = useState("world");

  const ping = useQuery(
    orpc.ping.queryOptions({ input: { name: name.trim() || "world" } }),
  );

  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.title}>It works</Text>
      <Text style={styles.label}>Your name</Text>
      <TextInput
        accessibilityLabel="Your name"
        style={styles.input}
        value={name}
        onChangeText={setName}
      />
      {ping.isPending ? (
        <Text style={styles.muted}>Calling the API…</Text>
      ) : null}
      {ping.isError ? (
        <Text style={styles.error}>{ping.error.message}</Text>
      ) : null}
      {ping.isSuccess ? <Text testID="ping">{ping.data.message}</Text> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "center", gap: 12, padding: 24 },
  title: { fontSize: 28, fontWeight: "600" },
  label: { fontSize: 14 },
  input: { borderWidth: 1, borderColor: "#ccc", borderRadius: 6, padding: 10 },
  muted: { color: "#6b7280" },
  error: { color: "#dc2626" },
});
