import type { MDXInstance } from 'astro';

type GuideFrontmatter = {
  title: string;
  question: string;
  description: string;
};

const modules = import.meta.glob<MDXInstance<GuideFrontmatter>>('../content/field-guide/*.mdx', { eager: true });

export const revisedArticles = Object.fromEntries(
  Object.entries(modules).map(([path, article]) => {
    const filename = path.slice(path.lastIndexOf('/') + 1);
    return [filename.replace(/\.mdx$/, ''), article];
  }),
);
