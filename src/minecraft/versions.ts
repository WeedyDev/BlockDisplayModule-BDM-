export const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'

/** Versions the editor exposes in the version picker. */
export const SUPPORTED_VERSIONS = [
  '26.4',
  '1.21.8',
  '1.21.7',
  '1.21.6',
  '1.21.5',
  '1.21.4',
  '1.21.3',
  '1.21.2',
  '1.21.1',
  '1.21',
] as const

export interface VersionManifestEntry {
  id: string
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
  url: string
  time: string
  releaseTime: string
  sha1: string
  complianceLevel?: number
}

export interface VersionManifest {
  latest: {
    release: string
    snapshot: string
  }
  versions: VersionManifestEntry[]
}

export interface VersionDetails {
  id: string
  type: string
  time?: string
  releaseTime?: string
  mainClass?: string
  assets?: string
  complianceLevel?: number
  downloads: {
    client: {
      sha1: string
      size: number
      url: string
    }
  }
}

export async function fetchManifest(): Promise<VersionManifest> {
  const response = await fetch(MANIFEST_URL, { cache: 'no-store' })
  if (!response.ok) throw new Error(`Version manifest request failed (${response.status})`)
  return (await response.json()) as VersionManifest
}

export async function fetchVersionDetails(version: string): Promise<VersionDetails> {
  const manifest = await fetchManifest()
  const entry = manifest.versions.find((candidate) => candidate.id === version)
  if (!entry) throw new Error(`Minecraft ${version} was not found in the version manifest`)

  const response = await fetch(entry.url, { cache: 'no-store' })
  if (!response.ok) throw new Error(`Version details request failed (${response.status})`)
  return (await response.json()) as VersionDetails
}

/** Releases supported by the editor, newest first. */
export function supportedReleases(manifest: VersionManifest): string[] {
  const supported = new Set<string>(SUPPORTED_VERSIONS)
  const releases = manifest.versions
    .filter((entry) => entry.type === 'release' && supported.has(entry.id))
    .map((entry) => entry.id)
  const missing = SUPPORTED_VERSIONS.filter((version) => !releases.includes(version))
  return [...releases, ...missing]
}
