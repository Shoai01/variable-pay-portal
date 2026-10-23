import pytest

from app.services.grading_stats import grade_bucket


@pytest.mark.parametrize(
    ("stored", "bucket"),
    [
        ("Grade A", "A"),
        ("A", "A"),
        ("grade b", "B"),
        ("Grade C", "C"),
        ("Grade D", "D"),
        ("Not Payable", "NP"),
        ("not payable", "NP"),
        ("Grade Z", None),
        ("", None),
        (None, None),
    ],
)
def test_grade_bucket_normalises_stored_grades(stored: str | None, bucket: str | None) -> None:
    assert grade_bucket(stored) == bucket
