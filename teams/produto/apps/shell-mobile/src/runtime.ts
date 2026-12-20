// Motor de componentes remotos deste app: hub, chave, armazenamento local e o shared scope.
// O app escolhe o que entrega aos componentes (React, React Native, design system, motor) —
// é o equivalente do shared scope do Module Federation, como na web.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import * as ReactNative from "react-native";
import * as Tokens from "@poc/tokens";
import * as UiNative from "@poc/ui-native";
import { Directory, File, Paths } from "expo-file-system";
import { NativeRemoteRuntime, createRemoteApi, type NativeStorage } from "@poc/remote-native";

const HUB_URL = (process.env.EXPO_PUBLIC_HUB_URL ?? "http://localhost:4001").replace(/\/$/, "");
const HUB_PUBLIC_KEY = process.env.EXPO_PUBLIC_HUB_PUBLIC_KEY ?? "";
const POLL_MS = Number(process.env.EXPO_PUBLIC_HUB_POLL_MS ?? 5000);

/** Manifesto, versões fixadas e bundles no disco do app (Documentos/mfe): abre offline. */
const root = new Directory(Paths.document, "mfe");

const storage: NativeStorage = {
  async read(key) {
    const file = new File(root, ...key.split("/"));
    return file.exists ? file.text() : null;
  },
  async write(key, value) {
    const file = new File(root, ...key.split("/"));
    file.parentDirectory.create({ intermediates: true, idempotent: true });
    if (!file.exists) file.create();
    await file.write(value);
  },
};

/** Apaga o cache local (bundles e manifesto): a próxima abertura baixa tudo do hub. */
export function clearLocalCache() {
  if (root.exists) root.delete();
}

type Navigate = (href: string) => void;
let navigateImpl: Navigate = () => {};
/** A tela registra como navegar (os componentes pedem caminhos da web, ex.: "/checkout"). */
export function setNavigator(fn: Navigate) {
  navigateImpl = fn;
}

/** Leva a uma tela do app pelo caminho (o mesmo da web, ex.: "/checkout"). */
export function navigateTo(href: string) {
  navigateImpl(href);
}

export const runtime = new NativeRemoteRuntime({
  hubUrl: HUB_URL,
  hubPublicKey: HUB_PUBLIC_KEY,
  storage,
  pollMs: POLL_MS,
  shared: {
    react: React,
    "react/jsx-runtime": JSXRuntime,
    "react-native": ReactNative,
    "@poc/tokens": Tokens,
    "@poc/ui-native": UiNative,
    "@poc/remote-api": createRemoteApi((href) => navigateImpl(href)),
  },
});

export const HUB = HUB_URL;
