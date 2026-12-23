"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reopenUpdateAction } from "../actions";

export default function Reopen({ id }: { id: string }) {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="a-row">
      <button
        type="button"
        className="a-btn is-ghost"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await reopenUpdateAction(id);
            if (r.ok) router.refresh();
            else setErr(r.message);
          })
        }
      >
        고쳐서 다시 올리기
      </button>
      {err && <p className="a-error" role="alert">{err}</p>}
    </div>
  );
}
