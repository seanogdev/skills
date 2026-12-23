export default [
  {
    files: ['src/routes/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['**/store/*'] }] },
  },
];
