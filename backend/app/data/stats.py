import pandas as pd
import math


def prepare_data(rows):
    columns = [
        "feedback_id", "date", "city",
        "channel", "rating", "comment",
        "sentiment", "theme"
    ]

    df = pd.DataFrame(rows, columns=columns)

    df["rating"] = pd.to_numeric(
        df["rating"], errors="coerce"
    )

    df["sentiment"] = (
        df["sentiment"].fillna("").str.strip().str.lower()
    )

    df["month"] = pd.to_datetime(
        df["date"], errors="coerce"
    ).dt.strftime("%Y-%m")

    df["is_mismatch"] = (
        (df["rating"] == 5) &
        (df["sentiment"] == "negative")
    )

    return df


def filter_comments(
    rows,
    city=None,
    channel=None,
    sentiment=None,
    theme=None,
    rating=None,
    month=None,
    mismatch=False,
    search=None,
    page=1,
    page_size=20
):
    df = prepare_data(rows)

    analysed = len(df)

    filters = {
        "city": city,
        "channel": channel,
        "sentiment": sentiment,
        "theme": theme,
        "month": month
    }

    for column, value in filters.items():
        if value and str(value).lower() != "all":
            df = df[
                df[column].fillna("").astype(str).str.lower()
                == str(value).lower()
            ]

    if rating not in (None, "", "all"):
        df = df[df["rating"] == int(rating)]

    if search and search.strip():
        search = search.strip()

        search_columns = [
            "comment",
            "feedback_id",
            "city",
            "theme"
        ]

        mask = pd.Series(
            False, index=df.index, dtype=bool
        )

        for column in search_columns:
            mask |= df[column].fillna("").astype(str).str.contains(
                search,
                case=False,
                regex=False
            )

        df = df[mask]

    mismatch_count = int(df["is_mismatch"].sum())

    if mismatch:
        df = df[df["is_mismatch"]]

    count = len(df)

    page_size = max(1, int(page_size))
    page_count = max(1, math.ceil(count / page_size))

    page = max(1, min(int(page), page_count))

    start = (page - 1) * page_size
    end = start + page_size

    paginated = df.iloc[start:end]

    records = paginated.astype(object).where(
        pd.notna(paginated), None
    ).to_dict(orient="records")

    return {
        "count": count,
        "analysed": analysed,
        "page": page,
        "page_size": page_size,
        "page_count": page_count,
        "mismatch_count": mismatch_count,
        "rows": records
    }


def get_filter_options(rows):
    df = prepare_data(rows)

    def unique_values(column):
        return sorted(
            value for value in
            df[column].dropna().unique().tolist()
            if str(value).strip()
        )

    return {
        "cities": unique_values("city"),
        "channels": unique_values("channel"),
        "themes": unique_values("theme"),
        "months": unique_values("month"),
        "sentiments": unique_values("sentiment"),
        "ratings": [1, 2, 3, 4, 5]
    }