{
  description = "Next.js + Supabase dev environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

    flake-utils.url = "github:numtide/flake-utils";

    # Makes direnv + flakes smooth
    nix-direnv.url = "github:nix-community/nix-direnv";
  };

  outputs =
    {
      nixpkgs,
      flake-utils,
      nix-direnv,
      ...
    }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = import nixpkgs {
          inherit system;
          config.allowUnfree = true;
          overlays = [
            nix-direnv.overlays.default
          ];
        };
      in
      {
        devShells.default = pkgs.mkShell {
          name = "nextjs-supabase-dev";

          packages = with pkgs; [
            # --- Core ---
            nodejs
            bun
            yarn
            pnpm

            # --- Supabase ---
            # Not from nixpkgs: the CLI comes from the `supabase` devDependency
            # (node_modules/.bin, same version as CI). nixpkgs' supabase-cli is
            # v2, where `db push` without --local targets the LINKED REMOTE
            # project; the package.json scripts assume v3 (local by default).
            # The npm binary needs `programs.nix-ld.enable = true` on NixOS.

            # --- TypeScript / JS tooling ---
            typescript
            # typescript-language-server
            vscode-langservers-extracted
            tailwindcss-language-server

            # --- Lint / Format helpers ---
            eslint
            biome
            prettier

            ## IA
            claude-code
            opencode
            antigravity-ide-fhs
            google-chrome

            # --- Utilities ---
            jq
            ripgrep
            fd
            git
            gh
          ];

          # Environment variables
          shellHook = ''
            export PATH=$PWD/node_modules/.bin:$PATH

            echo "🚀 Next.js + Supabase dev shell ready"
            echo "Node: $(node --version)"
            if supabase --version >/dev/null 2>&1; then
              echo "Supabase: $(supabase --version)"
            else
              echo "⚠️  Supabase CLI not runnable: run 'pnpm install'; on NixOS enable programs.nix-ld"
            fi
          '';
        };
      }
    );
}
