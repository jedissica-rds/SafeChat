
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
  signingPublicKey: string;
}

export interface Group {
  id: string;
  name: string;
  imageUrl: string | null;
  createdById: string;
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

export async function updateGroup(
  groupId: string,
  data: {
    name?: string;
    imageUrl?: string | null;
  },
): Promise<Group> {
  const response = await request<ApiResponse<Group>>(
    `/api/groups/${encodeURIComponent(groupId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(data),
    },
  );

  return response.data;
}

export async function addGroupMembers(
  groupId: string,
  usernames: string[],
): Promise<Group> {
  const response = await request<ApiResponse<Group>>(
    `/api/groups/${encodeURIComponent(groupId)}/members`,
    {
      method: "POST",
      body: JSON.stringify({ users: usernames }),
    },
  );

  return response.data;
}

export async function removeGroupMember(
  groupId: string,
  userId: string,
): Promise<Group> {
  const response = await request<ApiResponse<Group>>(
    `/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
    {
      method: "DELETE",
    },
  );

  return response.data;
}

export function toMemberPublicKeys(group: Group): GroupMemberPublicKey[] {
  return group.members.map((member) => ({
    userId: member.id,
    publicKey: member.publicKey,
  }));
}


export async function uploadGroupImage(
  groupId: string,
  file: File,
): Promise<Group> {
  const formData = new FormData();
  formData.append("image", file);

  const response = await request<ApiResponse<Group>>(
    `/api/groups/${encodeURIComponent(groupId)}/image`,
    {
      method: "POST",
      body: formData,
    },
  );

  return response.data;
}
