use std::{env, path::PathBuf};

use nine_hundred_project_lib::fixture_library::{
    default_transfer_fixture_root, smoke_transfer_fixture_library, write_transfer_fixture_library,
};

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}

fn run() -> Result<(), String> {
    let command = parse_command(env::args().skip(1).collect())?;
    match command {
        Command::Refresh { root, force } => {
            let catalog =
                write_transfer_fixture_library(&root, force).map_err(|error| error.to_string())?;
            print_json(&catalog)
        }
        Command::Smoke { root } => {
            let report =
                smoke_transfer_fixture_library(&root).map_err(|error| error.to_string())?;
            print_json(&report)
        }
    }
}

enum Command {
    Refresh { root: PathBuf, force: bool },
    Smoke { root: PathBuf },
}

fn parse_command(args: Vec<String>) -> Result<Command, String> {
    if args.is_empty() {
        return Err(usage());
    }

    let mut root = default_transfer_fixture_root();
    let mut force = false;
    let mut index = 1usize;

    while index < args.len() {
        match args[index].as_str() {
            "--root" => {
                let value = args.get(index + 1).ok_or_else(usage)?;
                root = PathBuf::from(value);
                index += 2;
            }
            "--force" => {
                force = true;
                index += 1;
            }
            _ => return Err(usage()),
        }
    }

    match args[0].as_str() {
        "refresh" => Ok(Command::Refresh { root, force }),
        "smoke" => Ok(Command::Smoke { root }),
        _ => Err(usage()),
    }
}

fn print_json<T: serde::Serialize>(value: &T) -> Result<(), String> {
    let output = serde_json::to_string_pretty(value).map_err(|error| error.to_string())?;
    println!("{output}");
    Ok(())
}

fn usage() -> String {
    "usage: cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- <refresh|smoke> [--root <path>] [--force]".into()
}
