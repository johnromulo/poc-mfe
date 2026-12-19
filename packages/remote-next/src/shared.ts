// Shared scope do lado do cliente (e do SSR do modo "client"): a MESMA instância destes
// módulos do host é entregue aos bundles remotos, que os importam por nome.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import * as clsx from "clsx";
import * as tailwindMerge from "tailwind-merge";
import * as cva from "class-variance-authority";
import { provideSharedScope } from "@poc/remote-runtime/client";

// __esModule: o interop do esbuild trata o objeto como módulo ESM (named + default)
const esm = (ns: object) => ({ ...ns, __esModule: true });

export function provideHostSharedScope() {
  provideSharedScope({
    react: React,
    "react/jsx-runtime": JSXRuntime,
    clsx: esm(clsx),
    "tailwind-merge": esm(tailwindMerge),
    "class-variance-authority": esm(cva),
  });
}
