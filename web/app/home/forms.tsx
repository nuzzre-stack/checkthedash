"use client";
import { useActionState } from "react";
import { addPerson, createFamily } from "@/lib/family-actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

export function CreateFamilyForm() {
  const [state, action] = useActionState(createFamily, {});
  return (
    <form action={action} className="stack">
      <label>Family name<input name="name" placeholder="The Hansens" maxLength={80} required /></label>
      <FormMessage state={state} />
      <SubmitButton>Start my free trial</SubmitButton>
    </form>
  );
}

export function AddPersonForm() {
  const [state, action] = useActionState(addPerson, {});
  return (
    <form action={action} className="stack">
      <h3>Add someone</h3>
      <div className="inline-form">
        <label>Name<input name="name" maxLength={60} required /></label>
        <label>
          They are your
          <select name="relationship" defaultValue="child">
            <option value="child">Child</option>
            <option value="parent">Parent</option>
            <option value="grandparent">Grandparent</option>
            <option value="partner">Partner</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>Birthday (optional)<input name="birthday" type="date" /></label>
      </div>
      <FormMessage state={state} />
      <SubmitButton>Add</SubmitButton>
    </form>
  );
}
