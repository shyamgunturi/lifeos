import { NextResponse } from "next/server";
import { connection } from "next/server";

/**
 * Digital Asset Links for the Android app (Trusted Web Activity), served at
 * /.well-known/assetlinks.json. It proves the Play Store app and this website belong together,
 * so the app opens full-screen without a browser bar.
 * Set ANDROID_SHA256 in Vercel to the "SHA-256 certificate fingerprint" from
 * Play Console → Setup → App signing (comma-separate several).
 */
export async function GET() {
  await connection(); // read the fingerprint at request time, so no rebuild is needed
  const fingerprints = (process.env.ANDROID_SHA256 ?? "")
    .split(",")
    .map((f) => f.trim().toUpperCase())
    .filter((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f));
  const body = fingerprints.length
    ? [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: process.env.ANDROID_PACKAGE ?? "com.shyamgunturi.lifeos",
            sha256_cert_fingerprints: fingerprints,
          },
        },
      ]
    : [];
  return NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=3600" } });
}
