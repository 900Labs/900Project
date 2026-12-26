// @vitest-environment node

import { readFileSync, readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, type AST } from "svelte/compiler";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { LOCALE_OPTIONS } from "./types";

const sourceDirectory = fileURLToPath(new URL("../../", import.meta.url));
const sourceFiles = readdirSync(sourceDirectory, {
  recursive: true,
  encoding: "utf8",
})
  .map((file) => file.split(sep).join("/"))
  .sort();
const locales = LOCALE_OPTIONS.map(({ value }) => value);
const localeNames = new Set<string>(locales);

function readSource(file: string) {
  return readFileSync(join(sourceDirectory, file), "utf8");
}

function walkTypescript(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node);
  ts.forEachChild(node, (child) => walkTypescript(child, visit));
}

function propertyName(name: ts.PropertyName | undefined): string | undefined {
  if (!name) return undefined;
  if (ts.isIdentifier(name)) return name.text;
  const literal = ts.isComputedPropertyName(name) ? name.expression : name;
  if (ts.isStringLiteralLike(literal) || ts.isNumericLiteral(literal))
    return literal.text;
  return undefined;
}

function sourceLocation(node: ts.Node) {
  const source = node.getSourceFile();
  const { line } = source.getLineAndCharacterOfPosition(node.getStart());
  return `${source.fileName}:${line + 1}`;
}

function objectBindings(source: ts.SourceFile) {
  const bindings = new Map<string, ts.Expression>();
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const { name, initializer } of statement.declarationList
      .declarations) {
      if (ts.isIdentifier(name) && initializer)
        bindings.set(name.text, initializer);
    }
  }
  return bindings;
}

function propertyValue(
  property: ts.ObjectLiteralElementLike,
  bindings: ReadonlyMap<string, ts.Expression>,
) {
  if (ts.isPropertyAssignment(property)) return property.initializer;
  if (ts.isShorthandPropertyAssignment(property))
    return bindings.get(property.name.text);
  return undefined;
}

function flattenCopy(
  node: ts.Expression,
  name: string,
  bindings: ReadonlyMap<string, ts.Expression>,
  entries: Map<string, string>,
) {
  if (ts.isStringLiteralLike(node)) {
    entries.set(name, node.text);
  } else if (ts.isTemplateExpression(node)) {
    let text = node.head.text;
    for (const span of node.templateSpans) {
      if (!ts.isIdentifier(span.expression)) {
        throw new Error(
          `${sourceLocation(span)} ${name} must use a named placeholder`,
        );
      }
      text += `{${span.expression.text}}${span.literal.text}`;
    }
    entries.set(name, text);
  } else if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) {
    // Amount examples use simple template functions instead of catalog tokens.
    flattenCopy(node.body, name, bindings, entries);
  } else if (ts.isObjectLiteralExpression(node)) {
    for (const property of node.properties) {
      const field = propertyName(property.name);
      const value = propertyValue(property, bindings);
      if (field === undefined || !value) {
        throw new Error(
          `${sourceLocation(property)} ${name} must use a named translation value`,
        );
      }
      flattenCopy(value, name ? `${name}.${field}` : field, bindings, entries);
    }
  } else if (ts.isArrayLiteralExpression(node)) {
    node.elements.forEach((value, index) => {
      flattenCopy(
        value,
        name ? `${name}.${index}` : String(index),
        bindings,
        entries,
      );
    });
  } else {
    throw new Error(
      `${sourceLocation(node)} ${name} must use literal translation text`,
    );
  }
}

function placeholders(text: string) {
  return (text.match(/\{[a-zA-Z]\w*\}/g) ?? []).sort();
}

function checkLocaleRows(
  rows: ReadonlyMap<string, Map<string, string>>,
  context: string,
) {
  expect([...rows.keys()].sort(), `${context} locales`).toEqual(
    [...locales].sort(),
  );
  const english = rows.get("en")!;
  expect(english.size, `${context} entries`).toBeGreaterThan(0);
  for (const [locale, row] of rows) {
    expect([...row.keys()].sort(), `${context} ${locale} keys`).toEqual(
      [...english.keys()].sort(),
    );
    for (const [key, text] of row) {
      const message = `${context} ${locale} ${key}`;
      expect(text.trim(), message).not.toBe("");
      expect(placeholders(text), message).toEqual(
        placeholders(english.get(key)!),
      );
    }
  }
}

const typescriptSources = sourceFiles
  .filter(
    (file) =>
      file.startsWith("lib/") &&
      file.endsWith(".ts") &&
      !file.endsWith(".test.ts"),
  )
  .map((file) =>
    ts.createSourceFile(
      `src/${file}`,
      readSource(file),
      ts.ScriptTarget.Latest,
      true,
    ),
  );

describe("localization source catalogs", () => {
  it("keeps all locale-indexed maps populated with the same keys and placeholders", () => {
    let checked = 0;
    for (const source of typescriptSources) {
      const bindings = objectBindings(source);
      // These six numeric offsets address the tuple representation in bindCatalog.
      const languageIndex =
        source.fileName === "src/lib/i18n/ui.ts"
          ? bindings.get("LANGUAGE_INDEX")
          : undefined;
      walkTypescript(source, (node) => {
        if (!ts.isObjectLiteralExpression(node)) return;
        if (node === languageIndex || node.parent === languageIndex) return;
        const names = node.properties.map((property) =>
          propertyName(property.name),
        );
        if (!names.some((name) => name !== undefined && localeNames.has(name)))
          return;

        const context = sourceLocation(node);
        const rows = new Map<string, Map<string, string>>();
        for (const [index, property] of node.properties.entries()) {
          const locale = names[index];
          const value = propertyValue(property, bindings);
          if (!locale || !value)
            throw new Error(`${context} has an unreadable locale row`);
          const entries = new Map<string, string>();
          flattenCopy(value, "", bindings, entries);
          rows.set(locale, entries);
        }
        checkLocaleRows(rows, context);
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("keeps the private native error catalog populated with six complete locale rows", () => {
    const source = typescriptSources.find(
      (file) => file.fileName === "src/lib/i18n/native-errors.ts",
    )!;
    const initializer = objectBindings(source).get("NATIVE_ERRORS");
    if (
      !initializer ||
      !ts.isSatisfiesExpression(initializer) ||
      !ts.isObjectLiteralExpression(initializer.expression)
    ) {
      throw new Error("Expected NATIVE_ERRORS to be a literal catalog");
    }
    // Exported tuple catalogs are checked through bindCatalog in ui.test.ts.
    const rows = new Map(
      locales.map((locale) => [locale, new Map<string, string>()]),
    );
    for (const property of initializer.expression.properties) {
      const key = propertyName(property.name);
      if (
        !key ||
        !ts.isPropertyAssignment(property) ||
        !ts.isArrayLiteralExpression(property.initializer)
      ) {
        throw new Error(
          `${sourceLocation(property)} must be a named native error translation tuple`,
        );
      }
      const { elements } = property.initializer;
      expect(elements, key).toHaveLength(locales.length);
      for (const [index, message] of elements.entries()) {
        if (!ts.isStringLiteralLike(message)) {
          throw new Error(
            `${sourceLocation(message)} must be literal native error text`,
          );
        }
        rows.get(locales[index])!.set(key, message.text);
      }
    }
    checkLocaleRows(rows, sourceLocation(initializer));
  });

  it("rejects duplicate object keys before the last value can overwrite earlier copy", () => {
    const duplicates: string[] = [];
    for (const source of typescriptSources) {
      walkTypescript(source, (node) => {
        if (!ts.isObjectLiteralExpression(node)) return;
        const names = new Set<string>();
        for (const property of node.properties) {
          const name = propertyName(property.name);
          if (name === undefined) continue;
          if (names.has(name))
            duplicates.push(`${sourceLocation(property)} ${name}`);
          names.add(name);
        }
      });
    }
    expect(duplicates).toEqual([]);
  });
});

const visibleAttributes = new Set([
  "alt",
  "aria-braillelabel",
  "aria-brailleroledescription",
  "aria-description",
  "aria-label",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
  "label",
  "placeholder",
  "title",
]);

type Expression = AST.ExpressionTag["expression"];
type MarkupNode = AST.Fragment["nodes"][number];

function hasStaticAttribute(
  node: AST.ElementLike,
  name: string,
  value: string,
) {
  return node.attributes.some(
    (attribute) =>
      attribute.type === "Attribute" &&
      attribute.name === name &&
      Array.isArray(attribute.value) &&
      attribute.value.length === 1 &&
      attribute.value[0].type === "Text" &&
      attribute.value[0].data === value,
  );
}

function isVisibleAttribute(node: AST.ElementLike, name: string) {
  return (
    visibleAttributes.has(name) ||
    (name === "value" &&
      node.name === "input" &&
      ["button", "reset", "submit"].some((kind) =>
        hasStaticAttribute(node, "type", kind),
      )) ||
    (name === "content" &&
      node.name === "meta" &&
      hasStaticAttribute(node, "name", "description"))
  );
}

function fixedCopyInMarkup(file: string, source: string) {
  const violations: string[] = [];

  function check(text: string, start: number, attribute?: string) {
    const copy = text.trim().replace(/\s+/gu, " ");
    if (!/\p{L}/u.test(copy)) return;
    if (
      file === "App.svelte" &&
      ((!attribute && (copy === "900Project" || copy === "900 Labs")) ||
        (attribute === "placeholder" && copy === "900Project.sqlite"))
    )
      return;

    const line = source.slice(0, start).split("\n").length;
    violations.push(
      `src/${file}:${line} ${attribute ?? "text"}: ${JSON.stringify(copy)}`,
    );
  }

  function visitExpression(
    expression: Expression,
    start: number,
    attribute?: string,
  ) {
    const visit = (child: Expression) =>
      visitExpression(child, start, attribute);
    switch (expression.type) {
      case "Literal":
        if (typeof expression.value === "string")
          check(expression.value, start, attribute);
        break;
      case "TemplateLiteral":
        expression.quasis.forEach(({ value }) =>
          check(value.cooked ?? value.raw, start, attribute),
        );
        expression.expressions.forEach(visit);
        break;
      case "ConditionalExpression":
        visit(expression.consequent);
        visit(expression.alternate);
        break;
      case "LogicalExpression":
        if (expression.operator !== "&&") visit(expression.left);
        // This nullish fallback displays the MIME identifier from attachment metadata.
        if (
          file === "App.svelte" &&
          !attribute &&
          expression.operator === "??" &&
          expression.left.type === "MemberExpression" &&
          !expression.left.computed &&
          expression.left.property.type === "Identifier" &&
          expression.left.property.name === "media_type" &&
          expression.right.type === "Literal" &&
          expression.right.value === "application/octet-stream"
        )
          break;
        visit(expression.right);
        break;
      case "BinaryExpression":
        if (expression.operator === "+") {
          if (expression.left.type !== "PrivateIdentifier")
            visit(expression.left);
          visit(expression.right);
        }
        break;
    }
  }

  function visitFragment(fragment: AST.Fragment | null | undefined) {
    fragment?.nodes.forEach((node, index, siblings) =>
      visitNode(node, siblings[index + 1]),
    );
  }

  function visitNode(node: MarkupNode, next?: MarkupNode) {
    switch (node.type) {
      case "Text":
        // Preserve the short version prefix only when it prefixes the actual version.
        if (
          node.data.trim() === "v" &&
          (file === "App.svelte" || file === "lib/WorkspaceHero.svelte") &&
          next?.type === "ExpressionTag" &&
          next.expression.type === "Identifier" &&
          next.expression.name === "version"
        )
          break;
        check(node.data, node.start);
        break;
      case "ExpressionTag":
      case "HtmlTag":
        visitExpression(node.expression, node.start);
        break;
      case "IfBlock":
        visitFragment(node.consequent);
        visitFragment(node.alternate);
        break;
      case "AwaitBlock":
        visitFragment(node.pending);
        visitFragment(node.then);
        visitFragment(node.catch);
        break;
      case "EachBlock":
        visitFragment(node.body);
        visitFragment(node.fallback);
        break;
      case "SnippetBlock":
        visitFragment(node.body);
        break;
      default:
        if ("attributes" in node) {
          for (const attribute of node.attributes) {
            if (
              attribute.type !== "Attribute" ||
              attribute.value === true ||
              !isVisibleAttribute(node, attribute.name)
            )
              continue;
            const parts = Array.isArray(attribute.value)
              ? attribute.value
              : [attribute.value];
            for (const part of parts) {
              if (part.type === "Text")
                check(part.data, part.start, attribute.name);
              else visitExpression(part.expression, part.start, attribute.name);
            }
          }
        }
        if ("fragment" in node) visitFragment(node.fragment);
    }
  }

  visitFragment(parse(source, { filename: file, modern: true }).fragment);
  return violations;
}

describe("localized Svelte markup", () => {
  it("routes visible text and accessible labels through locale-aware copy", () => {
    const files = sourceFiles.filter((file) => file.endsWith(".svelte"));
    expect(files.length).toBeGreaterThan(0);
    expect(
      files.flatMap((file) => fixedCopyInMarkup(file, readSource(file))),
    ).toEqual([]);
  });
});
