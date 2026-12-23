import tseslint from 'typescript-eslint';
export default tseslint.config(
  { ignores: ['.wxt/**', '.output/**', 'node_modules/**', 'zipdrop-extension.zip'] },
  ...tseslint.configs.recommended,
);

