import prisma from "@/utils/database";
import { withKey } from "@/lib/withAuth";
import { invalidateWorkspaceBan } from "@/utils/workspaceBans";
import type { NextApiRequest, NextApiResponse } from "next";
function parseId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function getHeader(req: NextApiRequest, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

export default withKey(handler);

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const workspaceId = parseId(req.query.id);
  if (!workspaceId)
    return res
      .status(400)
      .json({ success: false, error: "Missing workspace ID" });

  switch (req.method) {
    case "GET":
      return listBans(req, res, workspaceId);
    case "POST":
      return createBan(req, res, workspaceId);
    case "DELETE":
      return removeBan(req, res, workspaceId);
    default:
      return res
        .status(405)
        .json({ success: false, error: "Method not allowed" });
  }
}

async function listBans(
  req: NextApiRequest,
  res: NextApiResponse,
  workspaceId: number,
) {
  if (!req.query.userid) {
    const bans = await prisma.workspaceBan.findMany({
      where: { workspaceGroupId: workspaceId },
    });
    return res.status(200).json({ success: true, data: bans });
  }

  const userId = parseId(req.query.userid);
  if (!userId) {
    return res
      .status(400)
      .json({
        success: false,
        error: "Validation for parameter userid failed",
      });
  }

  const ban = await prisma.workspaceBan.findUnique({
    where: {
      workspaceGroupId_userId: {
        workspaceGroupId: workspaceId,
        userId: BigInt(userId),
      },
    },
  });
  if (!ban) {
    return res
      .status(404)
      .json({ success: false, error: `No ban records for ${userId} found.` });
  }

  return res.status(200).json({ success: true, data: ban });
}

async function createBan(
  req: NextApiRequest,
  res: NextApiResponse,
  workspaceId: number,
) {
  const userIdHeader = getHeader(req, "userid");
  const moderatorIdHeader = getHeader(req, "moderatorid");
  if (!userIdHeader || !moderatorIdHeader) {
    return res.status(400).json({
      success: false,
      error: "Missing required header(s) (either userid or moderatorid)",
    });
  }

  const userId = parseId(userIdHeader);
  if (!userId) {
    return res
      .status(400)
      .json({ success: false, error: "Validation for header userid failed" });
  }

  const moderatorId = parseId(moderatorIdHeader);
  if (!moderatorId) {
    return res
      .status(400)
      .json({
        success: false,
        error: "Validation for header moderatorid failed",
      });
  }

  const existing = await prisma.workspaceBan.findUnique({
    where: {
      workspaceGroupId_userId: {
        workspaceGroupId: workspaceId,
        userId: BigInt(userId),
      },
    },
  });
  if (existing) {
    return res
      .status(409)
      .json({
        success: false,
        error: `${userId} is already banned from the workspace`,
      });
  }

  const ban = await prisma.workspaceBan.create({
    data: {
      workspaceGroupId: workspaceId,
      userId: BigInt(userId),
      bannedById: BigInt(moderatorId),
      reason: getHeader(req, "reason") ?? null,
    },
  });

  await invalidateWorkspaceBan(workspaceId, userId);

  return res.status(201).json({ success: true, data: ban });
}

async function removeBan(
  req: NextApiRequest,
  res: NextApiResponse,
  workspaceId: number,
) {
  const userIdHeader = getHeader(req, "userid");
  if (!userIdHeader) {
    return res
      .status(400)
      .json({ success: false, error: "Missing required header userid" });
  }

  const userId = parseId(userIdHeader);
  if (!userId) {
    return res
      .status(400)
      .json({ success: false, error: "Validation for header userid failed" });
  }

  const where = {
    workspaceGroupId_userId: {
      workspaceGroupId: workspaceId,
      userId: BigInt(userId),
    },
  };

  const existing = await prisma.workspaceBan.findUnique({ where });
  if (!existing) {
    return res
      .status(404)
      .json({
        success: false,
        error: `${userId} isn't banned from the workspace`,
      });
  }

  await prisma.workspaceBan.delete({ where });

  await invalidateWorkspaceBan(workspaceId, userId);

  return res
    .status(200)
    .json({
      success: true,
      data: `Revoked the workspace ban from user ${userId}`,
    });
}
