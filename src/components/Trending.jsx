import { useState, useEffect } from "react";
import dayjs from "dayjs";
import green from "../assets/green.svg";
import red from "../assets/red.svg";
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
  const collectedArticles = [];
  const seenArticles = new Set();

  for (let offset = 1; offset <= MAX_LOOKBACK_DAYS; offset++) {
    if (collectedArticles.length >= 10) break;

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

    const remaining = 10 - collectedArticles.length;

    const candidates = comparisons.filter(
      (article) => !seenArticles.has(article.article),
    );

    const articlesWithImages = await Promise.all(
      candidates.map(async (article) => ({
        ...article,
        image: await fetchArticleImage(article.article),
      })),
    );

    const validArticles = articlesWithImages
      .filter((article) => article.image)
      .slice(0, remaining);

    validArticles.forEach((article) => {
      seenArticles.add(article.article);

      collectedArticles.push({
        ...article,
        displayRank: collectedArticles.length + 1,
      });
    });
  }

  return collectedArticles
    .sort((a, b) => b.views - a.views)
    .map((article, index) => ({
      ...article,
      displayRank: index + 1,
    }));
};

const cleanTitle = (title) => title.replace(/\(.*?\)/g, "").replace(/_/g, " ");

const truncateTitleToFit = (element, title) => {
  if (!element) return title;

  const availableWidth = element.clientWidth;

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  const styles = window.getComputedStyle(element);
  context.font = styles.font;

  if (context.measureText(title).width <= availableWidth) {
    return title;
  }

  let low = 0;
  let high = title.length;

  while (low < high) {
    const mid = Math.ceil((low + high) / 2);

    if (
      context.measureText(`${title.slice(0, mid).trimEnd()}...`).width <=
      availableWidth
    ) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }

  return `${title.slice(0, low).trimEnd()}...`;
};

function Trending() {
  const [displayTitles, setDisplayTitles] = useState({});
  const [topArticles, setTopArticles] = useState([]);

  // Fetch articles
  useEffect(() => {
    const load = async () => {
      const results = await sortTopHits();
      setTopArticles(results);
    };

    load();
  }, []);

  // Dynamically truncate article titles
  useEffect(() => {
    if (!topArticles.length) return;

    const elements = document.querySelectorAll(".apiarticles .articles");

    const updateTitles = () => {
      const updatedTitles = {};

      elements.forEach((element) => {
        const article = element.dataset.title;

        updatedTitles[article] = truncateTitleToFit(
          element,
          cleanTitle(article),
        );
      });

      setDisplayTitles(updatedTitles);
    };

    const observer = new ResizeObserver(updateTitles);

    document.querySelectorAll(".apiarticles .data").forEach((element) => {
      observer.observe(element);
    });

    updateTitles();

    return () => observer.disconnect();
  }, [topArticles]);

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
          const displayTitle = displayTitles[article.article] ?? title;

          return (
            <li key={article.article}>
              <div className="indicator">
                {getTrendIcon(article)}
                <div className="rank">{article.displayRank}</div>
              </div>

              <div>
                <div>
                  {article.image && (
                    <a
                      href={`https://en.wikipedia.org/wiki/${encodeURIComponent(
                        article.article,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <img
                        src={article.image}
                        className="article-thumbnail"
                        alt={`${title} thumbnail`}
                        loading="lazy"
                      />
                    </a>
                  )}
                </div>
              </div>

              <div className="data">
                <a
                  href={`https://en.wikipedia.org/wiki/${encodeURIComponent(
                    article.article,
                  )}`}
                  className="articles"
                  data-title={article.article}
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
