import type { Database } from './database.types';
import { supabase } from './supabase';

export type Pet = Database['public']['Tables']['pets']['Row'];

export type PetInput = {
  name: string;
  species: string;
  breed: string;
  description: string;
};

const BUCKET = 'pet-photos';

export function photoUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// Photos live in a folder named after the user's id, as the storage rules require.
export async function uploadPhoto(userId: string, blob: Blob): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error('Could not upload the photo. Try again.');
  return path;
}

export async function removePhotos(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await supabase.storage.from(BUCKET).remove(paths);
}

export async function listMyPets(userId: string): Promise<Pet[]> {
  const { data, error } = await supabase
    .from('pets')
    .select('*')
    .eq('owner_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error('Could not load your pets.');
  return data ?? [];
}

export async function getPet(id: string): Promise<Pet | null> {
  const { data, error } = await supabase
    .from('pets')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error('Could not load this pet.');
  return data;
}

function toRow(input: PetInput, photoPaths: string[]) {
  return {
    name: input.name.trim(),
    species: input.species.trim(),
    breed: input.breed.trim() || null,
    description: input.description.trim() || null,
    photo_paths: photoPaths,
  };
}

export async function createPet(
  userId: string,
  input: PetInput,
  photoPaths: string[],
): Promise<Pet> {
  const { data, error } = await supabase
    .from('pets')
    .insert({ owner_id: userId, ...toRow(input, photoPaths) })
    .select('*')
    .single();
  if (error) throw new Error('Could not save the pet. Try again.');
  return data;
}

export async function updatePet(
  id: string,
  input: PetInput,
  photoPaths: string[],
): Promise<Pet> {
  const { data, error } = await supabase
    .from('pets')
    .update(toRow(input, photoPaths))
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error('Could not save the pet. Try again.');
  return data;
}

export async function deletePet(pet: Pet): Promise<void> {
  const { data, error } = await supabase
    .from('pets')
    .delete()
    .eq('id', pet.id)
    .select('id');
  if (error || !data || data.length === 0) {
    throw new Error('Could not delete this pet.');
  }
  await removePhotos(pet.photo_paths);
}
