// Análise estática do fork. Roda pelo scripts/checar.mjs (etapa "lint").
// Pega o erro que o teste não vê: variável que não existe (o `shelf is not defined` da aba
// Memory Card ficou três versões escondido num catch), chave duplicada, código inalcançável.
import globals from 'globals';

const regras = {
  'no-undef': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-args': 'error',
  'no-dupe-else-if': 'error',
  'no-duplicate-case': 'error',
  'no-const-assign': 'error',
  'no-func-assign': 'error',
  'no-import-assign': 'error',
  'no-unreachable': 'error',
  'no-self-assign': 'error',
  'no-self-compare': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
  'no-sparse-arrays': 'error',
  'no-cond-assign': ['error', 'except-parens'],
  'getter-return': 'error',
  'no-setter-return': 'error',
  'no-async-promise-executor': 'error',
  'no-compare-neg-zero': 'error',
  'no-unused-vars': ['error', { vars: 'all', args: 'none', caughtErrors: 'none', ignoreRestSiblings: true, varsIgnorePattern: '^_' }],
};

export default [
  { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  {
    files: ['main/fork/**/*.js', 'tests/fork/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: { ...globals.node } },
    rules: regras,
  },
  {
    files: ['renderer/fork/**/*.js'],
    // module/require: arquivo do renderer que também é lido pelos testes no Node (guardado por typeof)
    languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: { ...globals.browser, module: 'readonly', require: 'readonly' } },
    rules: regras,
  },
];
