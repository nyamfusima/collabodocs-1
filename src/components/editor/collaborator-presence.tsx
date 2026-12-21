"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getActivePresence, type ActivePresenceEntry, type PresenceEntry } from "@/lib/realtime/presence";
import type { DocumentRole } from "@/types";

const PRESENCE_HEARTBEAT_MS = 30_000;
const PRESENCE_EXPIRY_MS = 90_000;

export function CollaboratorPresence({ documentId, permission }: { documentId: string; permission: DocumentRole }) {
  const [collaborators, setCollaborators] = useState<ActivePresenceEntry[]>([]);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    let currentUserId: string | null = null;
    let currentLabel = "Collaborator";
    let subscribed = false;

    function syncPresence() {
      if (!channel || !currentUserId) return;
      setCollaborators(
        getActivePresence(channel.presenceState<PresenceEntry>(), currentUserId, Date.now(), PRESENCE_EXPIRY_MS),
      );
    }

    async function join() {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error || !data.user) {
        if (error) console.error("Presence identity lookup failed", error);
        setUnavailable(true);
        return;
      }

      currentUserId = data.user.id;
      const metadataName = data.user.user_metadata?.full_name;
      currentLabel = typeof metadataName === "string" && metadataName.trim() ? metadataName.trim() : "Collaborator";
      channel = supabase.channel(`document-presence:${documentId}`, {
        config: { private: true, presence: { key: data.user.id } },
      });

      channel.on("presence", { event: "sync" }, syncPresence).subscribe((status, subscribeError) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          subscribed = true;
          const track = async () => {
            if (!active || !subscribed || !channel) return;
            try {
              const result = await channel.track({ userId: currentUserId, label: currentLabel, seenAt: Date.now() });
              if (!active) return;
              if (result !== "ok") {
                console.error("Presence update was rejected", result);
                setUnavailable(true);
              } else {
                syncPresence();
                setUnavailable(false);
              }
            } catch (error) {
              if (!active) return;
              console.error("Presence update failed", error);
              setUnavailable(true);
            }
          };
          if (heartbeat) clearInterval(heartbeat);
          void track();
          heartbeat = setInterval(() => void track(), PRESENCE_HEARTBEAT_MS);
          setUnavailable(false);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          subscribed = false;
          if (heartbeat) clearInterval(heartbeat);
          heartbeat = null;
          setCollaborators([]);
          console.error("Presence channel failed", status, subscribeError);
          setUnavailable(true);
        }
      });
    }

    void join().catch((error: unknown) => {
      if (!active) return;
      console.error("Unable to start document presence", error);
      setUnavailable(true);
    });

    return () => {
      active = false;
      if (heartbeat) clearInterval(heartbeat);
      if (channel) {
        void supabase.removeChannel(channel).then((status) => {
          if (status !== "ok") console.error("Unable to leave document presence channel", status);
        });
      }
    };
  }, [documentId]);

  return (
    <div className="flex items-center gap-2" aria-label="Collaborator presence">
      {unavailable ? (
        <span className="text-muted-foreground text-xs" role="status">
          Presence unavailable
        </span>
      ) : (
        <>
          <span className="text-muted-foreground text-xs">{collaborators.length} active</span>
          <ul className="flex -space-x-2" aria-label="Active collaborators">
            {collaborators.slice(0, 5).map((person) => (
              <li key={person.userId}>
                <span
                  title={person.self ? `You (${permission})` : person.label}
                  aria-label={person.self ? `You, ${permission}` : person.label}
                  className={`border-surface flex size-7 items-center justify-center rounded-full border-2 text-[10px] font-semibold ${
                    person.self ? "bg-primary text-primary-foreground" : "bg-accent text-accent-foreground"
                  }`}
                >
                  {person.self ? "You" : person.label.slice(0, 1).toUpperCase()}
                </span>
              </li>
            ))}
          </ul>
          {collaborators.length > 5 && (
            <span className="text-muted-foreground text-xs">+{collaborators.length - 5}</span>
          )}
        </>
      )}
    </div>
  );
}
