import { useState, useEffect } from "react";
import dayjs from "dayjs";
import green from "../assets/green.svg";
import red from "../assets/red.svg";
import blue from "../assets/blue.svg";
import "../Trending.css";

const BASE_URL =
  "https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/";

const MAX_LOOKBACK_DAYS = 14;

const EXCLUDED_ARTICLES = new Set([
  "Main_Page",
  "Special:Search",
  "Wikipedia:Featured_pictures",
  "Pornhub",
  "Porno_y_helado",
  ".xxx",
  "XNXX",
  ".xyz",
  "wiki.phtml",
  "Module:Wd",
  "File:Icons8_flat_missed_call.svg",
  "Fuck",
  "Category:Redirects_from_moves",
]);

const fetchTopHitsForDate = async (date) => {
  const url = `${BASE_URL}${date.format("YYYY/MM/DD")}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error(`Error fetching data: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    console.error(`Fetch error for ${date.format("YYYY-MM-DD")}:`, error);
    return null;
  }
};

const fetchArticleImage = async (articleTitle) => {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    articleTitle,
  )}`;

  try {
    const response = await fetch(url);

    if (!response.ok) return null;

    const data = await response.json();

    return data.thumbnail?.source || null;
  } catch (error) {
    console.error(`Image fetch error for ${articleTitle}:`, error);
    return null;
  }
};

const normalizeArticles = (data) =>
  data?.items?.[0]?.articles
    ?.filter((article) => !EXCLUDED_ARTICLES.has(article.article))
    .slice(0, 10) || [];

const buildArticleComparison = (currentArticles, previousArticles) => {
  const previousMap = new Map();

  previousArticles.forEach((article, index) => {
    previousMap.set(article.article, index + 1);
  });

  return currentArticles.map((article, index) => ({
    article: article.article,
    views: article.views,
    displayRank: index + 1,
    previousDisplayRank: previousMap.get(article.article) ?? null,
  }));
};

const sortTopHits = async () => {
  const today = dayjs();

  for (let offset = 1; offset <= MAX_LOOKBACK_DAYS; offset++) {
    const currentDate = today.subtract(offset, "day");
    const previousDate = today.subtract(offset + 1, "day");

    const [currentData, previousData] = await Promise.all([
      fetchTopHitsForDate(currentDate),
      fetchTopHitsForDate(previousDate),
    ]);

    const currentArticles = normalizeArticles(currentData);

    if (currentArticles.length === 0) continue;

    const previousArticles = normalizeArticles(previousData);

    const comparisons = buildArticleComparison(
      currentArticles,
      previousArticles,
    );

    const articlesWithImages = await Promise.all(
      comparisons.map(async (article) => ({
        ...article,
        image: await fetchArticleImage(article.article),
      })),
    );

    return articlesWithImages;
  }

  return [];
};

const cleanTitle = (title) => title.replace(/\(.*?\)/g, "").replace(/_/g, " ");

const truncateTitle = (title, length) =>
  title.length > length ? title.slice(0, length).trimEnd() + "..." : title;

function Trending() {
  const [topArticles, setTopArticles] = useState([]);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 600);

  useEffect(() => {
    const load = async () => {
      const results = await sortTopHits();
      setTopArticles(results);
    };

    load();

    const handleResize = () => setIsMobile(window.innerWidth < 600);

    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const getTrendIcon = (article) => {
    const { displayRank, previousDisplayRank } = article;

    if (previousDisplayRank == null) {
      return (
        <img src={green} className="trend-icon up" aria-hidden="true" alt="" />
      );
    }

    if (displayRank < previousDisplayRank) {
      return (
        <img src={green} className="trend-icon up" aria-hidden="true" alt="" />
      );
    }

    if (displayRank > previousDisplayRank) {
      return (
        <img src={red} className="trend-icon down" aria-hidden="true" alt="" />
      );
    }

    return null;
  };

  return (
    <div className="apiarticles">
      <ul>
        {topArticles.map((article) => {
          const title = cleanTitle(article.article);
          const displayTitle = isMobile ? truncateTitle(title, 42) : title;

          return (
            <li key={article.article}>
              <div className="indicator">
                {getTrendIcon(article)}
                <div className="rank">{article.displayRank}</div>
              </div>
              <div>
                {article.image && (
                  <img
                    src={article.image}
                    className="article-thumbnail"
                    alt=""
                    loading="lazy"
                  />
                )}
              </div>
              <div className="data">
                <a
                  href={`https://en.wikipedia.org/wiki/${encodeURIComponent(
                    article.article,
                  )}`}
                  className="articles"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {displayTitle}
                </a>

                <div className="views">{article.views.toLocaleString()}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default Trending;
