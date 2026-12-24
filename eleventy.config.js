import { eleventyImageTransformPlugin } from "@11ty/eleventy-img";
import syntaxHighlight from "@11ty/eleventy-plugin-syntaxhighlight";
import markdownIt from "markdown-it";
import markdownItAnchor from "markdown-it-anchor";
import mathjax3 from "markdown-it-mathjax3";
import markdownItFootnote from "markdown-it-footnote";
import eleventyGoogleFonts from "eleventy-google-fonts";
import pluginTOC from "eleventy-plugin-toc";
import { minify } from "terser";
import { feedPlugin } from "@11ty/eleventy-plugin-rss";

const md = markdownIt({ html: true });

// All images in posts will be wrapped with this
function imgWrap(inner) {
  return `<div class="expand-img"><button aria-haspopup="dialog" aria-label="Expand image">${inner}</button><dialog>${inner}</dialog></div>`;
}

function codeBlockWrap(inner) {
  return `<div class="code-block-container">${inner}</div>`;
}

export default function (eleventyConfig) {
  const proxy = (tokens, idx, options, _env, self) =>
    self.renderToken(tokens, idx, options);

  // Override image rendering to use popups
  const defaultImageRender = md.renderer.rules.image || proxy;
  md.renderer.rules.image = function (tokens, idx, options, env, self) {
    return imgWrap(defaultImageRender(tokens, idx, options, env, self));
  };

  // Wrap code blocks in `div`
  const defaultFenceRender = md.renderer.rules.fence || proxy;
  md.renderer.rules.fence = function (tokens, idx, options, env, self) {
    return codeBlockWrap(defaultFenceRender(tokens, idx, options, env, self));
  };
  const defaultCodeBlockRender = md.renderer.rules.code_block || proxy;
  md.renderer.rules.code_block = function (tokens, idx, options, env, self) {
    return codeBlockWrap(defaultCodeBlockRender(tokens, idx, options, env, self));
  };

  eleventyConfig.setLibrary("md", md.use(markdownItFootnote));
  // Override the way headers are rendered in markdown to be shifted by 1
  // Taken from https://github.com/markdown-it/markdown-it/issues/871#issuecomment-1752196424
  const defaultHeadingOpenRenderer = md.renderer.rules["heading_open"] || proxy;
  const defaultHeadingCloseRenderer =
    md.renderer.rules["heading_close"] || proxy;
  const increase = (tokens, idx) => {
    // Don't go smaller than 'h6'
    if (parseInt(tokens[idx].tag[1]) < 6) {
      tokens[idx].tag = tokens[idx].tag[0] + (parseInt(tokens[idx].tag[1]) + 1);
    }
  };
  md.renderer.rules["heading_open"] = function (
    tokens,
    idx,
    options,
    env,
    self,
  ) {
    increase(tokens, idx);
    return defaultHeadingOpenRenderer(tokens, idx, options, env, self);
  };
  md.renderer.rules["heading_close"] = function (
    tokens,
    idx,
    options,
    env,
    self,
  ) {
    increase(tokens, idx);
    return defaultHeadingCloseRenderer(tokens, idx, options, env, self);
  };

  md.renderer.rules["blockquote_open"] = function () {
    return '<aside class="side-info">';
  };
  md.renderer.rules["blockquote_close"] = function () {
    return "</aside>";
  };

  // Default footnote renderer without brackets
  md.renderer.rules.footnote_caption = function (tokens, idx) {
    let n = Number(tokens[idx].meta.id + 1).toString();
    if (tokens[idx].meta.subId > 0) n += `:${tokens[idx].meta.subId}`;
    return n;
  };
  const refDefaultRender = md.renderer.rules.footnote_ref;
  md.renderer.rules.footnote_ref = function (tokens, idx, options, env, self) {
    return refDefaultRender(tokens, idx, options, env, self).replace(
      "<a",
      '<a role="doc-noteref" aria-label="go to footnote"',
    );
  };
  const fnDefaultRender = md.renderer.rules.footnote_anchor;
  md.renderer.rules.footnote_anchor = function (
    tokens,
    idx,
    options,
    env,
    self,
  ) {
    return fnDefaultRender(tokens, idx, options, env, self).replace(
      "<a",
      '<a role="doc-backlink" aria-label="back to text"',
    );
  };
  md.renderer.rules.footnote_block_open = () =>
    "<hr/>\n" +
    '<section class="footnotes" role="doc-endnotes">\n' +
    '<ol class="footnotes-list">\n';
  md.renderer.rules.footnote_block_close = () => "</ol>" + "</section>";

  eleventyConfig.addPassthroughCopy("./src/img/");
  eleventyConfig.addPassthroughCopy("./src/fonts/");
  // Favicons
  eleventyConfig.addPassthroughCopy({ "./src/favicon/*": "." });

  eleventyConfig.setLibrary("md", md.use(mathjax3));
  eleventyConfig.setLibrary(
    "md",
    md.use(markdownItAnchor, {
      permalink: markdownItAnchor.permalink.headerLink(),
    }),
  );

  eleventyConfig.addCollection("sortedPosts", function (collectionApi) {
    return collectionApi.getFilteredByTag("posts").sort(function (a, b) {
      return b.date - a.date;
    });
  });

  eleventyConfig.addShortcode("img", function (name, alt) {
    const wrapped = imgWrap(
      `<img src="/img/${this.page.fileSlug}/${name}" alt="${alt}" />`,
    );
    return `${wrapped}<p></p>`;
  });

  eleventyConfig.addPlugin(eleventyGoogleFonts);
  eleventyConfig.addPlugin(syntaxHighlight, {
    preAttributes: {
      class: ({ language }) => `language-${language || "plain"}`,
    },
    errorOnInvalidLanguage: false,
  });
  eleventyConfig.addPlugin(pluginTOC);
  eleventyConfig.addPlugin(eleventyImageTransformPlugin, {
    extensions: "html",
    formats: ["webp", "jpeg"],
    defaultAttributes: {
      loading: "lazy",
      decoding: "async",
    },
  });

  eleventyConfig.addFilter("jsmin", async function (code) {
    try {
      const minified = await minify(code, { module: true });
      return minified.code;
    } catch (err) {
      console.error("Terser error: ", err);
      return code;
    }
  });

  // Watch CSS files for changes
  eleventyConfig.setBrowserSyncConfig({
    files: ["dist/css/*.css"],
  });

  eleventyConfig.addPlugin(feedPlugin, {
    type: "rss",
    outputPath: "/rss.xml",
    collection: {
      name: "posts",
      limit: 0,
      sort: "auto",
    },
    metadata: {
      language: "en-us",
      title: "Diego Frias",
      subtitle: "My personal blog",
      base: "https://dzfrias.dev/",
      author: {
        name: "Diego Frias",
        email: "mail@dzfrias.dev",
      }
    }
  });

  return {
    markdownTemplateEngine: "njk",
    dataTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    dir: {
      input: "src",
      output: "dist",
    },
  };
}
