//! Error type shared by every Tauri command.
//!
//! Errors cross the IPC boundary as `{ code, message }`. The UI translates
//! `code` into the user's language and falls back to `message` (English).

use serde::ser::SerializeStruct;
use serde::{Serialize, Serializer};

/// Everything a command can fail with.
#[derive(Debug, thiserror::Error)]
pub enum CommandError {
    #[error("no folder is open")]
    NoWorkspace,
    #[error("folder not found")]
    FolderNotFound,
    #[error("the path is outside the open folder")]
    OutsideWorkspace,
    #[error("invalid file name or path")]
    InvalidPath,
    #[error("no releases have been published yet")]
    NoReleases,
    #[error("file system error: {0}")]
    Io(#[from] std::io::Error),
    #[error("network error: {0}")]
    Network(#[from] reqwest::Error),
    #[error("unexpected version format: {0}")]
    Version(#[from] semver::Error),
    #[error("a file with that name already exists")]
    AlreadyExists,
    #[error("links can't open programs or scripts")]
    BlockedFile,
    #[error("couldn't move the file to the trash: {0}")]
    Trash(String),
    #[error("couldn't write the PDF: {0}")]
    Pdf(String),
    #[error("window error: {0}")]
    Window(#[from] tauri::Error),
    #[error("internal state is unavailable")]
    State,
}

impl CommandError {
    /// Stable identifier the UI uses to pick a translated message.
    pub fn code(&self) -> &'static str {
        match self {
            Self::NoWorkspace => "no_workspace",
            Self::FolderNotFound => "folder_not_found",
            Self::OutsideWorkspace => "outside_workspace",
            Self::InvalidPath => "invalid_path",
            Self::NoReleases => "no_releases",
            Self::Io(_) => "io",
            Self::Network(_) => "network",
            Self::Version(_) => "version",
            Self::AlreadyExists => "already_exists",
            Self::BlockedFile => "blocked_file",
            Self::Trash(_) => "trash",
            Self::Pdf(_) => "pdf",
            Self::Window(_) => "window",
            Self::State => "state",
        }
    }
}

impl Serialize for CommandError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut out = serializer.serialize_struct("CommandError", 2)?;
        out.serialize_field("code", self.code())?;
        out.serialize_field("message", &self.to_string())?;
        out.end()
    }
}

pub type CommandResult<T> = Result<T, CommandError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_code_and_message() {
        let json = serde_json::to_value(CommandError::OutsideWorkspace).expect("serializable");
        assert_eq!(json["code"], "outside_workspace");
        assert_eq!(json["message"], "the path is outside the open folder");
    }
}
