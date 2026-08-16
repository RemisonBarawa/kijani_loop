import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { palette, PrimaryButton } from "@/components/kijani-ui";
import { ScreenContainer } from "@/components/screen-container";
import * as Auth from "@/lib/_core/auth";
import { trpc } from "@/lib/trpc";

const roles = [
  { key: "citizen", title: "Citizen", detail: "Request collections and earn rewards" },
  { key: "collector", title: "Collector", detail: "Receive assignments and complete routes" },
  { key: "recycler", title: "Recycler", detail: "Publish material demand and buy stock" },
  { key: "county_officer", title: "County officer", detail: "View service coverage and insights" },
] as const;

export default function SignInScreen() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+254");
  const [role, setRole] = useState<(typeof roles)[number]["key"]>("citizen");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const requestCode = trpc.phoneAuth.requestCode.useMutation({ onSuccess: () => setCodeSent(true), onError: (error) => Alert.alert("Could not send code", error.message) });
  const verifyCode = trpc.phoneAuth.verifyCode.useMutation({ onSuccess: async (result) => { await Auth.setSessionToken(result.sessionToken); await Auth.setUserInfo(result.user); router.replace("/" as never); }, onError: (error) => Alert.alert("Verification failed", error.message) });
  const busy = requestCode.isPending || verifyCode.isPending;
  const submit = () => { if (!codeSent) { requestCode.mutate({ phone }); return; } verifyCode.mutate({ phone, code, role, name: name || undefined }); };

  return <ScreenContainer edges={["top", "bottom", "left", "right"]} containerClassName="bg-[#F4F7F3]" className="bg-[#F4F7F3]"><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"><Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹</Text></Pressable><View style={styles.hero}><View style={styles.logo}><Text style={styles.logoText}>♻</Text></View><Text style={styles.title}>{codeSent ? "Enter your verification code" : "Sign in with your phone"}</Text><Text style={styles.subtitle}>{codeSent ? `We sent a six-digit code to ${phone}.` : "Choose the workspace you need, then verify your phone number."}</Text></View>{!codeSent ? <><Field label="YOUR NAME" value={name} onChangeText={setName} placeholder="e.g. Amina Mwangi" /><Field label="MOBILE NUMBER" value={phone} onChangeText={setPhone} placeholder="+254 712 345 678" keyboardType="phone-pad" /><Text style={styles.label}>YOUR PRIMARY WORKSPACE</Text><View style={styles.roleStack}>{roles.map((item) => <Pressable key={item.key} onPress={() => setRole(item.key)} style={[styles.roleCard, role === item.key && styles.roleSelected]}><View style={styles.radio}>{role === item.key ? <View style={styles.dot} /> : null}</View><View style={styles.roleCopy}><Text style={styles.roleTitle}>{item.title}</Text><Text style={styles.roleDetail}>{item.detail}</Text></View></Pressable>)}</View></> : <><Field label="SIX-DIGIT CODE" value={code} onChangeText={setCode} placeholder="000000" keyboardType="number-pad" maxLength={6} /><Pressable onPress={() => { setCodeSent(false); setCode(""); }} style={styles.change}><Text style={styles.changeText}>Use a different number</Text></Pressable></>}<PrimaryButton label={busy ? "Please wait…" : codeSent ? "Verify and continue" : "Send verification code"} onPress={submit} disabled={busy || (!codeSent && phone.length < 8) || (codeSent && code.length !== 6)} /><Text style={styles.disclaimer}>Kijani Loop uses your phone only to secure your account and send important collection updates.</Text></ScrollView></ScreenContainer>;
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) { return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput placeholderTextColor="#93A199" style={styles.input} {...props} /></View>; }
const styles = StyleSheet.create({ content: { padding: 20, paddingBottom: 36, gap: 18 }, back: { width: 42, height: 42, borderRadius: 14, backgroundColor: palette.paper, borderWidth: 1, borderColor: palette.line, alignItems: "center", justifyContent: "center" }, backText: { color: palette.ink, fontSize: 31, lineHeight: 32, marginTop: -4 }, hero: { gap: 7, marginTop: 10 }, logo: { width: 53, height: 53, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: palette.leaf, marginBottom: 5 }, logoText: { color: palette.lime, fontSize: 27 }, title: { color: palette.ink, fontSize: 27, lineHeight: 34, fontWeight: "900" }, subtitle: { color: palette.muted, fontSize: 14, lineHeight: 21 }, field: { gap: 7 }, label: { color: palette.muted, fontSize: 10, lineHeight: 15, letterSpacing: 1, fontWeight: "900" }, input: { minHeight: 52, paddingHorizontal: 15, borderRadius: 15, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper, color: palette.ink, fontSize: 15, fontWeight: "700" }, roleStack: { gap: 9 }, roleCard: { minHeight: 67, padding: 13, borderRadius: 17, backgroundColor: palette.paper, borderWidth: 1, borderColor: palette.line, flexDirection: "row", alignItems: "center", gap: 11 }, roleSelected: { backgroundColor: "#F0F8F2", borderColor: palette.leaf, borderWidth: 2 }, radio: { height: 19, width: 19, borderRadius: 10, borderWidth: 2, borderColor: "#A7B8AD", alignItems: "center", justifyContent: "center" }, dot: { height: 9, width: 9, borderRadius: 5, backgroundColor: palette.leaf }, roleCopy: { flex: 1 }, roleTitle: { color: palette.ink, fontSize: 14, lineHeight: 19, fontWeight: "900" }, roleDetail: { color: palette.muted, fontSize: 11, lineHeight: 16, marginTop: 1 }, change: { alignSelf: "center", marginTop: -8 }, changeText: { color: palette.leaf, fontSize: 12, lineHeight: 18, fontWeight: "800" }, disclaimer: { color: palette.muted, fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: -10 } });
