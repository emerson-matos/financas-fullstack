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

        # The `supabase` npm package ships a generic Linux binary, which NixOS
        # can't exec directly. Its JS launcher honours SUPABASE_CLI_BINARY_OVERRIDE,
        # so point it at this wrapper, which runs that same binary (version from
        # package.json, i.e. what CI uses) through Nix's dynamic loader.
        supabaseNpmCli = pkgs.writeShellScript "supabase-npm-cli" ''
          root="''${SUPABASE_NPM_ROOT:?run this inside the project dev shell}"
          pkg="$root/node_modules/supabase/package.json"
          if [ ! -f "$pkg" ]; then
            echo "supabase CLI not installed: run 'pnpm install'" >&2
            exit 127
          fi
          ver=$(${pkgs.jq}/bin/jq -r .version "$pkg")
          bin="$root/node_modules/.pnpm/@supabase+cli-linux-x64@$ver/node_modules/@supabase/cli-linux-x64/bin/supabase"
          exec ${pkgs.stdenv.cc.bintools.dynamicLinker} \
            --library-path ${pkgs.lib.makeLibraryPath [ pkgs.stdenv.cc.cc.lib ]} \
            "$bin" "$@"
        '';
      in
      {
        devShells.default = pkgs.mkShell {
          name = "nextjs-supabase-dev";

          # Used by node_modules/supabase/dist/supabase.js (x86_64 Linux only).
          SUPABASE_CLI_BINARY_OVERRIDE = pkgs.lib.optionalString (
            system == "x86_64-linux"
          ) "${supabaseNpmCli}";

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
            # On NixOS it runs via supabaseNpmCli above (no nix-ld needed).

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
            export SUPABASE_NPM_ROOT=$PWD

            echo "🚀 Next.js + Supabase dev shell ready"
            echo "Node: $(node --version)"
            if supabase --version >/dev/null 2>&1; then
              echo "Supabase: $(supabase --version)"
            else
              echo "⚠️  Supabase CLI not runnable: run 'pnpm install'"
            fi
          '';
        };
      }
    );
}
