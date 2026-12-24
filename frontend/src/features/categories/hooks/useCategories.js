import { useEffect, useState } from "react";
import { getCategoryTreeApi } from "../api/categoriesApi";

// The menus and the product filters all need the tree, so it is fetched once
let request = null;

const loadCategories = () => {
  request ??= getCategoryTreeApi()
    .then(({ data }) => data.categories)
    .catch(() => {
      request = null; // Try again next time
      return [];
    });
  return request;
};

export default function useCategories() {
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    let active = true;
    loadCategories().then((tree) => {
      if (active) setCategories(tree);
    });
    return () => {
      active = false;
    };
  }, []);

  return categories;
}
