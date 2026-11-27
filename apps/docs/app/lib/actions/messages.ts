"use server";

import { getAdminFor } from "@/lib/guard";

import { prisma } from "db";
import type { MessageStatus } from "db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { escapeHtmlLines, oneLine } from "@repo/email/html";
import { sendEmail } from "@repo/email/send";
import { renderReplyEmail } from "@repo/email/templates";
import { logger } from "@repo/shared/logger";
import { applyVars } from "@/(dashboard)/messages/text";

export type MessageResult = { ok: true } | { ok: false; error: string };


export async function markMessageRead(id: string): Promise<MessageResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  // don't walk a REPLIED row back to READ
  await prisma.contactMessage.updateMany({
    where: { id, status: "UNREAD" },
    data: { status: "READ", readAt: new Date() },
  });
  revalidatePath("/messages");
  return { ok: true };
}

export async function markMessageUnread(id: string): Promise<MessageResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  await prisma.contactMessage.updateMany({
    where: { id, status: { in: ["UNREAD", "READ"] } },
    data: { status: "UNREAD", readAt: null },
  });
  revalidatePath("/messages");
  return { ok: true };
}

export async function setMessageStarred(id: string, starred: boolean): Promise<MessageResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  await prisma.contactMessage.updateMany({ where: { id }, data: { starred } });
  revalidatePath("/messages");
  return { ok: true };
}

export async function deleteMessage(id: string): Promise<MessageResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  await prisma.contactMessage.delete({ where: { id } });
  revalidatePath("/messages");
  return { ok: true };
}

const BULK_ACTIONS = ["archive", "read", "spam", "inbox"] as const;

export type BulkAction = (typeof BULK_ACTIONS)[number];

const BulkInput = z.object({
  ids: z.array(z.string().min(1)).min(1, "Nothing was selected.").max(200),
  action: z.enum(BULK_ACTIONS),
});

export async function bulkUpdateMessages(input: {
  ids: string[];
  action: BulkAction;
}): Promise<{ ok: boolean; count?: number; error?: string }> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const parsed = BulkInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "That is not a valid bulk action." };
  }
  const { ids, action } = parsed.data;

  if (action === "inbox") {
    const filed = { id: { in: ids }, status: { in: ["ARCHIVED", "SPAM"] as MessageStatus[] } };
    const replied = await prisma.contactMessage.updateMany({
      where: { ...filed, repliedAt: { not: null } },
      data: { status: "REPLIED" },
    });
    const read = await prisma.contactMessage.updateMany({
      where: { ...filed, repliedAt: null },
      data: { status: "READ" },
    });
    revalidatePath("/messages");
    return { ok: true, count: replied.count + read.count };
  }

  const next: MessageStatus = action === "archive" ? "ARCHIVED" : action === "spam" ? "SPAM" : "READ";

  const where =
    action === "read"
      ? { id: { in: ids }, status: "UNREAD" as MessageStatus }
      : { id: { in: ids }, status: { not: next } };

  const updated = await prisma.contactMessage.updateMany({
    where,
    data: {
      status: next,
      ...(action === "read" ? { readAt: new Date() } : {}),
    },
  });

  revalidatePath("/messages");
  return { ok: true, count: updated.count };
}

const MAX_REPLY_CHARS = 10_000;

const ReplyInput = z.object({
  messageId: z.string().min(1),
  subject: z.string().trim().min(1, "The reply needs a subject.").max(200, "Keep the subject under 200 characters."),
  body: z
    .string()
    .trim()
    .min(1, "The reply is empty.")
    .max(MAX_REPLY_CHARS, `Keep the reply under ${MAX_REPLY_CHARS} characters.`),
  templateId: z.string().min(1).optional(),
});

export async function sendMessageReply(input: {
  messageId: string;
  subject: string;
  body: string;
  templateId?: string;
}): Promise<MessageResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const parsed = ReplyInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "That reply could not be read." };
  }

  const [message, sender] = await Promise.all([
    prisma.contactMessage.findUnique({
      where: { id: parsed.data.messageId },
      select: { id: true, name: true, email: true, purpose: true, notificationMessageId: true },
    }),
    prisma.adminUser.findUnique({ where: { id: admin.id }, select: { id: true, name: true } }),
  ]);
  if (!message) return { ok: false, error: "That message is no longer in the inbox." };

  const vars = { name: message.name, purpose: message.purpose ?? "" };
  const body = applyVars(parsed.data.body, vars);
  const subject = oneLine(applyVars(parsed.data.subject, vars)).slice(0, 200);

  const { html, text } = renderReplyEmail({ body, recipientName: message.name });

  // threads onto the notification copy in gmail
  const thread = message.notificationMessageId
    ? { inReplyTo: message.notificationMessageId, references: message.notificationMessageId }
    : {};

  const sent = await sendEmail({ to: message.email, subject, html, text, ...thread });

  const error = sent.ok ? null : (sent.error ?? "The mailer failed and returned no error text.");

  await prisma.messageReply.create({
    data: {
      messageId: message.id,
      subject,
      bodyHtml: html,
      bodyText: text,
      sentById: sender?.id ?? null,
      sentByName: sender?.name ?? admin.email,
      outboundMessageId: sent.messageId ?? null,
      deliveryOk: sent.ok,
      deliveryError: error,
    },
  });

  if (sent.ok) {
    await prisma.contactMessage.update({
      where: { id: message.id },
      data: { status: "REPLIED", repliedAt: new Date() },
    });
    if (parsed.data.templateId) {
      await prisma.replyTemplate.updateMany({
        where: { id: parsed.data.templateId },
        data: { useCount: { increment: 1 } },
      });
    }
  } else {
    logger.error("inbox", "reply send failed", { messageId: message.id, error });
  }

  revalidatePath("/messages");
  return sent.ok ? { ok: true } : { ok: false, error: error ?? "The reply was not sent." };
}

const TemplateInput = z.object({
  name: z.string().trim().min(1, "A template needs a name.").max(80, "Keep the name under 80 characters."),
  subject: z.string().trim().min(1, "A template needs a subject.").max(200, "Keep the subject under 200 characters."),
  body: z.string().trim().min(1, "A template needs a body.").max(MAX_REPLY_CHARS),
});

export async function createReplyTemplate(input: {
  name: string;
  subject: string;
  body: string;
}): Promise<MessageResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };

  const parsed = TemplateInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "That template could not be read." };
  }

  await prisma.replyTemplate.create({
    data: {
      name: parsed.data.name,
      subject: parsed.data.subject,
      bodyHtml: escapeHtmlLines(parsed.data.body),
    },
  });

  revalidatePath("/messages");
  return { ok: true };
}

export async function deleteReplyTemplate(id: string): Promise<MessageResult> {
  const admin = await getAdminFor();
  if (!admin) return { ok: false, error: "Unauthorized" };
  await prisma.replyTemplate.deleteMany({ where: { id } });
  revalidatePath("/messages");
  return { ok: true };
}
