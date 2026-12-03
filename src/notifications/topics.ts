/**
 * FCM topic names for published content.
 *
 * Apps subscribe to one topic per notification switch:
 *   posts-<category>-<audience>-<level>
 *   events-<audience>-<level>
 * iOS and Android must build exactly the same names.
 *
 * An empty audience or level list means "everyone", the same rule the apps
 * use to filter the feed, so the post goes to every known slug.
 */

type Slugged = { slug?: string | null } | null | undefined;

const slugs = (items: Slugged[] | null | undefined, all: string[]): string[] => {
  const picked = (items ?? [])
    .map((item) => item?.slug)
    .filter((slug): slug is string => !!slug);
  return picked.length > 0 ? [...new Set(picked)] : all;
};

export interface TopicTargets {
  audiences?: Slugged[] | null;
  levels?: Slugged[] | null;
}

export interface KnownSlugs {
  audiences: string[];
  levels: string[];
}

export const postTopics = (
  post: TopicTargets & { category?: Slugged },
  known: KnownSlugs,
): string[] => {
  const category = post.category?.slug;
  if (!category) return [];

  const topics: string[] = [];
  for (const audience of slugs(post.audiences, known.audiences)) {
    for (const level of slugs(post.levels, known.levels)) {
      topics.push(`posts-${category}-${audience}-${level}`);
    }
  }
  return topics;
};

export const eventTopics = (event: TopicTargets, known: KnownSlugs): string[] => {
  const topics: string[] = [];
  for (const audience of slugs(event.audiences, known.audiences)) {
    for (const level of slugs(event.levels, known.levels)) {
      topics.push(`events-${audience}-${level}`);
    }
  }
  return topics;
};
