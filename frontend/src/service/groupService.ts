import { request } from "./Http";
import type { GroupMemberPublicKey } from "../crypto/types";

interface ApiResponse<T> {
  status: string;
  code: string;
  message: string;
  data: T;
}

export interface GroupMember {
  id: string;
  username: string;
  name: string;
  publicKey: string;
}

export interface Group {
  id: string;
  name: string;
  createdAt: string;
  members: GroupMember[];
}

export async function getGroups(): Promise<Group[]> {
  const response = await request<ApiResponse<Group[]>>("/api/groups");
  return response.data;
}

export async function createGroup(data: {
  name: string;
  users: string[];
}): Promise<Group> {
  const response = await request<ApiResponse<Group>>("/api/groups", {
    method: "POST",
    body: JSON.stringify(data),
  });

  return response.data;
}

export function toMemberPublicKeys(group: Group): GroupMemberPublicKey[] {
  return group.members.map((member) => ({
    userId: member.id,
    publicKey: member.publicKey,
  }));
}