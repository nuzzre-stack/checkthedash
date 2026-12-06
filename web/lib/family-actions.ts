"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireParentViewer } from "@/lib/viewer";
import type { FormState } from "@/components/FormMessage";

// The database checks every one of these again (row-level security), so a
// tampered form can't reach another family. These checks just give friendlier errors.

const RELATIONSHIPS = ["child", "parent", "grandparent", "partner", "other"] as const;

export async function createFamily(_: FormState, form: FormData): Promise<FormState> {
  await requireParentViewer("/home");
  const parsed = z.string().trim().min(1, "Give your family a name.").max(80).safeParse(form.get("name"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_family", { family_name: parsed.data });
  if (error) return { error: error.message.includes("already belong") ? "You already belong to a family." : "We couldn't create your family. Please try again." };
  revalidatePath("/home");
  return {};
}

export async function addPerson(_: FormState, form: FormData): Promise<FormState> {
  const v = await requireParentViewer("/home");
  if (v.membership?.role !== "parent") return { error: "Only a parent can add people." };
  const parsed = z.object({
    name: z.string().trim().min(1, "Enter a name.").max(60),
    relationship: z.enum(RELATIONSHIPS),
    birthday: z.union([z.literal(""), z.iso.date()]).transform((d) => d || null),
  }).safeParse({ name: form.get("name"), relationship: form.get("relationship"), birthday: form.get("birthday") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("people").insert({ family_id: v.membership.familyId, ...parsed.data });
  if (error) return { error: "We couldn't add that person. Please try again." };
  revalidatePath("/home");
  return { notice: `Added ${parsed.data.name}.` };
}

export async function removePerson(form: FormData): Promise<void> {
  const v = await requireParentViewer("/home");
  const id = z.uuid().safeParse(form.get("personId"));
  if (!id.success || v.membership?.role !== "parent") return;
  const supabase = await createClient();
  await supabase.from("people").delete().eq("id", id.data).eq("family_id", v.membership.familyId);
  revalidatePath("/home");
}
