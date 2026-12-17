import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
    ogImage: z.string().default('/og/default.png'),
    project: z.string().optional(),
    projectStatus: z.string().optional(),
    role: z.string().optional(),
    language: z.string().default('zh-CN'),
    evidence: z
      .array(
        z.object({
          label: z.string(),
          value: z.string(),
          href: z.string().optional(),
        }),
      )
      .default([]),
  }),
});

export const collections = { blog };
