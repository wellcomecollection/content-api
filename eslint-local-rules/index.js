module.exports = {
  /**
   * Wants a blank line above a comment that follows a statement. Only looks
   * between statements (in a file, function body or other block), not between
   * fields in a type, properties in an object or props in JSX, where a blank
   * line would split a list that reads as one. Directive comments
   * (eslint-disable-next-line, @ts-expect-error, ...) belong to the line below,
   * so they're left alone, and so are comments between two imports, as
   * import-x/order doesn't allow a blank line inside a group of imports.
   */
  'blank-line-before-comment': {
    meta: {
      type: 'layout',
      docs: {
        description:
          'Require a blank line above a comment that follows a statement',
      },
      fixable: 'whitespace',
      schema: [],
      messages: {
        missingBlankLine: 'Add a blank line above this comment.',
      },
    },

    create(context) {
      const sourceCode = context.sourceCode;
      const DIRECTIVE =
        /^\s*(eslint[\s-]|@ts-|prettier-ignore|istanbul |c8 |v8 )/;

      function checkStatements(statements) {
        for (let i = 1; i < statements.length; i++) {
          const previous = statements[i - 1];
          const current = statements[i];

          if (
            previous.type === 'ImportDeclaration' &&
            current.type === 'ImportDeclaration'
          ) {
            continue;
          }

          const [comment] = sourceCode
            .getCommentsBefore(current)
            .filter(c => c.loc.start.line > previous.loc.end.line);

          if (!comment || DIRECTIVE.test(comment.value)) continue;

          const above = sourceCode.getTokenBefore(comment, {
            includeComments: true,
          });

          if (comment.loc.start.line - above.loc.end.line > 1) continue;

          context.report({
            loc: comment.loc,
            messageId: 'missingBlankLine',
            fix: fixer => {
              const lineStart = comment.range[0] - comment.loc.start.column;
              return fixer.insertTextBeforeRange([lineStart, lineStart], '\n');
            },
          });
        }
      }

      return {
        Program: node => checkStatements(node.body),
        BlockStatement: node => checkStatements(node.body),
        StaticBlock: node => checkStatements(node.body),
        SwitchCase: node => checkStatements(node.consequent),
        TSModuleBlock: node => checkStatements(node.body),
      };
    },
  },
};
