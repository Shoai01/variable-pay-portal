"""Generate DBML (for dbdiagram.io) from the SQLAlchemy models.

Usage (from backend/):  python scripts/generate_dbml.py > ../docs/database.dbml
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import (  # noqa: E402
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Integer,
    Numeric,
    String,
    Table,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB  # noqa: E402
from sqlalchemy.types import TypeEngine  # noqa: E402

import app.db.models  # noqa: E402, F401
from app.db.base import Base  # noqa: E402

APPEND_ONLY = {"audit_logs", "quarterly_grade_history"}


def dbml_type(type_: TypeEngine[object]) -> str:
    if isinstance(type_, BigInteger):
        return "bigint"
    if isinstance(type_, Integer):
        return "integer"
    if isinstance(type_, String):
        return f"varchar({type_.length})"
    if isinstance(type_, DateTime):
        return "timestamptz" if type_.timezone else "timestamp"
    if isinstance(type_, Date):
        return "date"
    if isinstance(type_, Boolean):
        return "boolean"
    if isinstance(type_, Numeric):
        return f"decimal({type_.precision},{type_.scale})"
    if isinstance(type_, JSONB):
        return "jsonb"
    raise TypeError(f"Unmapped type: {type_!r}")


def column_line(table: Table, column: Column[object]) -> str:
    settings: list[str] = []
    if column.primary_key:
        settings.append("pk")
        if isinstance(column.type, Integer):
            settings.append("increment")
    elif not column.nullable:
        settings.append("not null")
    if column.unique:
        settings.append("unique")
    if column.server_default is not None:
        default = str(column.server_default.arg)  # type: ignore[attr-defined]
        settings.append(f"default: `{default}`")
    suffix = f" [{', '.join(settings)}]" if settings else ""
    return f"  {column.name} {dbml_type(column.type)}{suffix}"


def table_block(table: Table) -> str:
    lines = [f"Table {table.name} {{"]
    lines += [column_line(table, column) for column in table.columns]

    indexes = []
    for constraint in table.constraints:
        if isinstance(constraint, UniqueConstraint) and len(constraint.columns) > 1:
            cols = ", ".join(column.name for column in constraint.columns)
            indexes.append(f"  ({cols}) [unique, name: '{constraint.name}']")
    for index in table.indexes:
        cols = ", ".join(str(getattr(c, "name", c)) for c in index.columns)
        cols = f"({cols})" if len(index.columns) > 1 else cols
        indexes.append(f"  {cols} [name: '{index.name}']")
    if indexes:
        lines += ["", "  indexes {", *[f"  {i}" for i in indexes], "  }"]

    notes = []
    for constraint in table.constraints:
        if isinstance(constraint, CheckConstraint):
            notes.append(f"CHECK {constraint.name}: {constraint.sqltext}")
    if table.name in APPEND_ONLY:
        notes.append("APPEND-ONLY: DB trigger rejects UPDATE, DELETE and TRUNCATE")
    if notes:
        body = "\n".join(f"    {note}" for note in notes)
        lines += ["", "  Note: '''", body, "  '''"]
    lines.append("}")
    return "\n".join(lines)


def references() -> list[str]:
    refs = []
    for table in Base.metadata.sorted_tables:
        for fk in table.foreign_keys:
            action = (fk.ondelete or "no action").lower()
            refs.append(
                f"Ref: {table.name}.{fk.parent.name} > "
                f"{fk.column.table.name}.{fk.column.name} [delete: {action}]"
            )
    return refs


def main() -> None:
    print("// Variable Pay Portal - generated from app/db/models by scripts/generate_dbml.py")
    print("// Paste into https://dbdiagram.io/d  (PostgreSQL)\n")
    print("Project variable_pay_portal {\n  database_type: 'PostgreSQL'\n}\n")
    for table in Base.metadata.sorted_tables:
        print(table_block(table), end="\n\n")
    print("\n".join(references()))


if __name__ == "__main__":
    main()
